-- BESHY Whisper · migraciones pendientes en STG (generado 2026-10-20)
-- Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente: se puede repetir.
-- NO incluye 20261014000002_rls_hardening.sql: aplicarlo aparte tras adaptar el cliente (docs/RLS_VERIFICATION.md §5).
BEGIN;

-- ===== 20261014000001_users_default_post_privacy =====
-- Preferencia "privado por defecto" usada por /api/user/settings y WhisperForm.
-- La columna existía en PROD pero nunca tuvo migración; STG la perdió al clonar el esquema.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS default_post_privacy TEXT NOT NULL DEFAULT 'public'
  CHECK (default_post_privacy IN ('public', 'private'));

-- ===== 20261014000003_subscriptions_event_ordering =====
-- Orden de eventos de Stripe: `event.created` (segundos Unix) del último evento
-- aplicado a la suscripción de cada fila. El webhook descarta eventos más
-- antiguos para la misma suscripción, de modo que un `customer.subscription.updated`
-- reintentado tarde no resucita una suscripción ya cancelada.
-- Aditiva e idempotente. Debe aplicarse ANTES de desplegar el webhook que la lee
-- (src/app/api/webhooks/stripe/subscription-sync.ts): sin la columna, el select
-- falla y todos los eventos de suscripción responden 500 (Stripe los reintenta).

ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS last_event_created BIGINT;

-- ===== 20261014000004_billing_lifecycle =====
-- Ciclo de vida de billing: expiración del trial propio (sin Stripe), aviso
-- previo de fin de trial y aviso legal de renovación (Ley 10/2025, art.
-- 97.1.p TRLGDCU: informar con >= 15 días de antelación del vencimiento y de
-- las consecuencias de no cancelar). Puramente aditivo e idempotente: solo
-- columnas nuevas NULL e índices parciales. Lo usan los crons
-- /api/cron/trial-expiry y /api/cron/renewal-reminders (src/lib/billing-lifecycle.ts).

-- Marca de "ya avisado de que el trial termina en 3 días" (una sola vez por trial).
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS trial_ending_notified_at TIMESTAMPTZ;

-- Marca de "ya avisado de que el trial ha terminado" (se fija en el mismo
-- UPDATE que baja la fila a Base, así que también sirve de auditoría).
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS trial_expired_notified_at TIMESTAMPTZ;

-- current_period_end del periodo cuyo aviso de renovación ya se envió. Un
-- periodo nuevo (current_period_end distinto) vuelve a habilitar el aviso.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS renewal_notified_period_end TIMESTAMPTZ;

-- Periodicidad de la suscripción de Stripe, necesaria para calcular el
-- importe del aviso de renovación. NULL = desconocida (filas anteriores a
-- esta migración, trials propios, fundadores); el webhook de Stripe debe
-- rellenarla.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS "interval" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_interval_check'
  ) THEN
    ALTER TABLE public.subscriptions
      ADD CONSTRAINT subscriptions_interval_check
      CHECK ("interval" IS NULL OR "interval" IN ('monthly', 'semiannual', 'annual'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_subscriptions_trialing_trial_end
  ON public.subscriptions(trial_end)
  WHERE status = 'trialing' AND stripe_subscription_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_active_period_end
  ON public.subscriptions(current_period_end)
  WHERE status = 'active' AND stripe_subscription_id IS NOT NULL AND cancel_at_period_end = false;

-- ===== 20261014000005_account_deletion_cascades =====
-- Borrado de cuenta (DELETE /api/user/account, src/lib/account-deletion.ts).
-- El borrado de datos se hace explícitamente en código, en orden de
-- dependencias, para no depender de las reglas ON DELETE de las tablas legacy
-- (users, entries, likes, objectives, follows, push_tokens), cuyo CREATE TABLE
-- no está en migraciones. Esta migración solo corrige las dos FKs trackeadas
-- que impedirían borrar una cuenta y el cálculo de posición de fundador.
-- Idempotente: se puede ejecutar varias veces.

-- 1. affiliate_commissions es contabilidad que hay que conservar (obligación
--    legal de facturación). Su referral_id era NOT NULL y sin ON DELETE, así
--    que borrar el referral de un usuario referido por un afiliado fallaba.
--    Se anonimiza: la comisión se queda y pierde el vínculo con el usuario.
ALTER TABLE public.affiliate_commissions
  ALTER COLUMN referral_id DROP NOT NULL;

ALTER TABLE public.affiliate_commissions
  DROP CONSTRAINT IF EXISTS affiliate_commissions_referral_id_fkey;

ALTER TABLE public.affiliate_commissions
  ADD CONSTRAINT affiliate_commissions_referral_id_fkey
  FOREIGN KEY (referral_id) REFERENCES public.referrals(id) ON DELETE SET NULL;

-- 2. referrals.code apuntaba a referral_codes sin ON DELETE: borrar el código
--    de un usuario (cascade desde users) fallaba si alguien se había registrado
--    con él. El código de usuario desaparece con su dueño; sus referidos ya
--    estaban activados, así que no hay re-atribución posible.
ALTER TABLE public.referrals
  DROP CONSTRAINT IF EXISTS referrals_code_fkey;

ALTER TABLE public.referrals
  ADD CONSTRAINT referrals_code_fkey
  FOREIGN KEY (code) REFERENCES public.referral_codes(code) ON DELETE CASCADE;

-- 3. Borrar una cuenta fundadora libera su plaza (el cupo se cuenta con
--    count(*)). La posición siguiente era count + 1, que tras liberar una plaza
--    intermedia colisiona con la UNIQUE de founders.position. Ahora es max + 1.
CREATE OR REPLACE FUNCTION public.grant_founder_if_available(p_user_id UUID)
RETURNS TABLE(granted BOOLEAN, "position" INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cap INTEGER;
  v_enabled BOOLEAN;
  v_count INTEGER;
  v_next_position INTEGER;
BEGIN
  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = p_user_id) THEN
    RETURN QUERY SELECT false, f.position FROM public.founders f WHERE f.user_id = p_user_id;
    RETURN;
  END IF;

  SELECT (value #>> '{}')::boolean INTO v_enabled
  FROM public.app_config WHERE key = 'founders_enabled' FOR UPDATE;

  IF v_enabled IS NOT TRUE THEN
    RETURN QUERY SELECT false, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT (value #>> '{}')::integer INTO v_cap
  FROM public.app_config WHERE key = 'founders_cap' FOR UPDATE;

  SELECT count(*) INTO v_count FROM public.founders;

  IF v_count >= v_cap THEN
    RETURN QUERY SELECT false, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT COALESCE(max(f.position), 0) + 1 INTO v_next_position FROM public.founders f;

  INSERT INTO public.founders (user_id, position) VALUES (p_user_id, v_next_position);

  RETURN QUERY SELECT true, v_next_position;
END;
$$;

-- ===== 20261020000001_user_safety =====
-- Moderación: denunciar contenido y bloquear usuarios (App Store 1.2 /
-- Google Play UGC). Lógica en src/lib/user-safety.ts; acceso solo por API
-- (supabaseAdmin). Aditiva e idempotente.

-- 1. Denuncias
CREATE TABLE IF NOT EXISTS public.user_reports (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  entry_id       UUID REFERENCES public.entries(id) ON DELETE SET NULL,
  reason         TEXT NOT NULL CHECK (reason IN ('spam', 'acoso', 'contenido_inapropiado', 'suplantacion', 'otro')),
  details        TEXT CHECK (details IS NULL OR char_length(details) <= 500),
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'actioned')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at    TIMESTAMPTZ,
  reviewed_by    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT user_reports_not_self CHECK (reporter_id <> target_user_id)
);

-- Límite diario por denunciante (count por ventana de 24 h).
CREATE INDEX IF NOT EXISTS user_reports_reporter_created_idx
  ON public.user_reports (reporter_id, created_at DESC);
-- Cola del panel de admin.
CREATE INDEX IF NOT EXISTS user_reports_status_created_idx
  ON public.user_reports (status, created_at DESC);

ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_reports FROM anon, authenticated;
GRANT ALL ON public.user_reports TO service_role;

-- 2. Bloqueos
CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);

-- La PK cubre "a quién bloqueé"; este índice cubre "quién me bloqueó".
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx
  ON public.user_blocks (blocked_id);

ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_blocks FROM anon, authenticated;
GRANT ALL ON public.user_blocks TO service_role;

-- 3. Whispers ocultados por moderación. No existía columna equivalente
--    (is_private es decisión del autor). La política pública de entries se
--    recrea con la misma condición que 20261014000002_rls_hardening.sql más
--    hidden_at IS NULL: así el feed (PostContext, select('*') con anon), el
--    canal realtime, el perfil y las tablas hijas (objectives,
--    entry_habit_snapshots, cuyas políticas consultan entries con permisos
--    de anon) dejan de mostrar el whisper sin tocar el código de cliente.
ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ;

DROP POLICY IF EXISTS entries_select_public ON public.entries;
CREATE POLICY entries_select_public ON public.entries
  FOR SELECT TO anon, authenticated
  USING ((is_private = false OR is_private IS NULL) AND hidden_at IS NULL);

-- ===== 20261020000002_focus_sessions =====
-- Sesiones de foco reales (base del futuro "Pueblo a tinta", PLAN_PRODUCTO_V2 §2).
-- El servidor es la fuente de verdad: started_at, pausas y valid_minutes los
-- calcula src/lib/focus-sessions.ts; el cliente nunca envía minutos.
-- Acceso solo vía API routes con service_role (sin grants a anon/authenticated).
-- Idempotente: se puede ejecutar varias veces.

CREATE TABLE IF NOT EXISTS public.focus_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('lectura', 'estudio', 'trabajo', 'creacion', 'otro')),
  -- NULL = sesión libre (sin cuenta atrás)
  planned_minutes INTEGER CHECK (planned_minutes IS NULL OR planned_minutes BETWEEN 1 AND 240),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paused_ms BIGINT NOT NULL DEFAULT 0 CHECK (paused_ms >= 0),
  -- Inicio de la pausa en curso (solo con status = 'paused')
  paused_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'paused', 'finished', 'abandoned')),
  ended_at TIMESTAMPTZ,
  valid_minutes INTEGER NOT NULL DEFAULT 0 CHECK (valid_minutes BETWEEN 0 AND 240),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 280),
  habit_id UUID REFERENCES public.habits(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Una sola sesión abierta (running/paused) por usuario.
CREATE UNIQUE INDEX IF NOT EXISTS uq_focus_sessions_one_open_per_user
  ON public.focus_sessions (user_id)
  WHERE status IN ('running', 'paused');

CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_started
  ON public.focus_sessions (user_id, started_at DESC);

ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.focus_sessions FROM anon, authenticated;

-- ===== 20261020000003_frogs =====
-- Sapos (Brian Tracy, "Eat That Frog" + regla de 2 minutos de James Clear).
-- Ver docs/PLAN_PRODUCTO_V2.md §8 y src/lib/frogs.ts. Aditivo e idempotente.
-- RLS activo sin grants a anon/authenticated: todo el acceso pasa por las
-- rutas /api/frogs/** con supabaseAdmin (service_role), que verifican sesión,
-- propiedad y plan.

-- Un sapo por usuario y día. `first_step` es el paso de <= 2 minutos.
CREATE TABLE IF NOT EXISTS public.frogs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  frog_date DATE NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  first_step TEXT NOT NULL CHECK (char_length(first_step) BETWEEN 1 AND 140),
  barrier TEXT CHECK (barrier IS NULL OR barrier IN ('sin_inicio', 'enorme', 'miedo', 'aburrido', 'depende')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'first_step', 'done')),
  first_step_done_at TIMESTAMPTZ,
  done_at TIMESTAMPTZ,
  feeling TEXT CHECK (feeling IS NULL OR char_length(feeling) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT frogs_one_per_day UNIQUE (user_id, frog_date)
);

CREATE INDEX IF NOT EXISTS idx_frogs_user_date ON public.frogs (user_id, frog_date DESC);

-- Árbol de pasos (Plus). depth 1 = cuelga del sapo; máximo 3 niveles.
CREATE TABLE IF NOT EXISTS public.frog_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  frog_id UUID NOT NULL REFERENCES public.frogs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.frog_steps(id) ON DELETE CASCADE,
  depth SMALLINT NOT NULL CHECK (depth BETWEEN 1 AND 3),
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 140),
  done BOOLEAN NOT NULL DEFAULT false,
  done_at TIMESTAMPTZ,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_frog_steps_frog ON public.frog_steps (frog_id, position);

-- Sapo compartido (Pro): owner invita a un partner de hábito; al aceptar,
-- ambos ven el estado del sapo del otro. El contenido (título) solo se ve si
-- su dueño activa *_shares_content.
CREATE TABLE IF NOT EXISTS public.frog_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  owner_shares_content BOOLEAN NOT NULL DEFAULT false,
  partner_shares_content BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT frog_shares_no_self CHECK (owner_id <> partner_id)
);

-- Un solo sapo compartido por persona en cada lado; el cruce (ser owner en
-- una y partner en otra) lo impide src/lib/frogs-store.ts.
CREATE UNIQUE INDEX IF NOT EXISTS uq_frog_shares_owner ON public.frog_shares (owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_frog_shares_partner ON public.frog_shares (partner_id);

-- Recordatorio matinal (Plus). nudge_time en hora local del servidor
-- (Europe/Madrid), 'HH:MM'. last_nudged_on hace idempotente el cron.
CREATE TABLE IF NOT EXISTS public.frog_settings (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  nudge_enabled BOOLEAN NOT NULL DEFAULT false,
  nudge_time TEXT CHECK (nudge_time IS NULL OR nudge_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  last_nudged_on DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_frog_settings_enabled ON public.frog_settings (nudge_enabled) WHERE nudge_enabled;

ALTER TABLE public.frogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frog_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frog_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frog_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.frogs FROM anon, authenticated;
REVOKE ALL ON public.frog_steps FROM anon, authenticated;
REVOKE ALL ON public.frog_shares FROM anon, authenticated;
REVOKE ALL ON public.frog_settings FROM anon, authenticated;

-- ===== 20261020000004_custom_guided_questions =====
-- Preguntas propias del modo guiado (plan Pro). Hasta 5 por franja y usuario;
-- el modo guiado cae a las preguntas predeterminadas cuando no hay filas.
-- Aditiva e idempotente. Todo acceso pasa por /api/user/guided-questions con
-- supabaseAdmin, por eso se habilita RLS sin ningún grant a anon/authenticated.

CREATE TABLE IF NOT EXISTS public.user_guided_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  franja TEXT NOT NULL CHECK (franja IN ('DIA', 'NOCHE')),
  position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 4),
  prompt TEXT NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 120),
  lines SMALLINT NOT NULL DEFAULT 1 CHECK (lines BETWEEN 1 AND 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, franja, position)
);

ALTER TABLE public.user_guided_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_guided_questions FROM anon, authenticated;

COMMIT;
