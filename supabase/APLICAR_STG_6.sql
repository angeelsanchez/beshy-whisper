-- BESHY Whisper · STG — bienvenida, aviso de fin de foco, soporte y visitas del pueblo desactivadas por defecto (generado 2026-10-21).
-- Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente: se puede repetir. Sustituye a APLICAR_STG_3/4/5.
BEGIN;

-- ===== 20261021000004_onboarding =====
-- Arranque guiado de 3 pasos (docs/research/ESTUDIO_RESENAS.md §5, P0 n.º 2).
-- `onboarded_at` marca que la persona ya vio (o saltó) el arranque, en todos sus
-- dispositivos. `onboarding_choice` guarda el pilar con el que quiso empezar.
-- Solo lo lee y escribe /api/user/onboarding con supabaseAdmin; si esta migración
-- no está aplicada, la app cae a localStorage (src/lib/onboarding.ts).
-- Aditivo e idempotente.

-- Las cuentas existentes ya conocen la app: al crear la columna se rellenan con la
-- hora de la migración (default no volátil, PG ≥ 11) y después se quita el default
-- para que solo las cuentas nuevas lleguen con NULL y vean el arranque.
-- En una segunda ejecución ADD COLUMN no hace nada y DROP DEFAULT no cambia nada.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS onboarded_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.users
  ALTER COLUMN onboarded_at DROP DEFAULT;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS onboarding_choice TEXT
  CHECK (onboarding_choice IS NULL OR onboarding_choice IN ('write', 'frog', 'focus', 'habit'));

-- ===== 20261021000005_focus_end_notice =====
-- Aviso push de "sesión completada" (docs/research/ESTUDIO_RESENAS.md, P0: nadie
-- avisa de que una sesión de foco ha terminado con la PWA en segundo plano).
-- `end_notified_at` marca que el cron /api/cron/focus-ends ya avisó de esa sesión;
-- se reclama con un UPDATE condicional (… WHERE end_notified_at IS NULL) para que
-- cada sesión reciba como mucho un aviso. Solo lo escribe src/lib/focus-end-notices.ts
-- con supabaseAdmin; si esta migración no está aplicada, el cron no envía nada y lo
-- registra una vez en el log.
-- Aditivo e idempotente. La tabla ya tiene RLS y ningún grant a anon/authenticated.

ALTER TABLE public.focus_sessions
  ADD COLUMN IF NOT EXISTS end_notified_at TIMESTAMPTZ;

-- Solo las sesiones con duración que siguen en marcha y sin avisar: el cron las
-- consulta cada minuto.
CREATE INDEX IF NOT EXISTS idx_focus_sessions_pending_end_notice
  ON public.focus_sessions (started_at)
  WHERE status = 'running' AND planned_minutes IS NOT NULL AND end_notified_at IS NULL;

-- ===== 20261021000006_support_messages =====
-- Soporte real (docs/research/TEST_USABILIDAD.md, P0-1): el formulario de
-- "Contactar soporte" era un setTimeout que no enviaba nada. Los mensajes se
-- guardan aquí y el equipo los atiende desde Admin → Soporte, respondiendo por
-- email. También es la vía de contacto de las condiciones de /precios
-- (desistimiento y reclamaciones).
-- Solo se accede por API (src/lib/support.ts con supabaseAdmin).
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS public.support_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL para invitados o si la cuenta se borra: el mensaje se conserva
  -- porque puede documentar un desistimiento o una reclamación.
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  -- Email de respuesta: el que escribe el invitado o el de la cuenta.
  email       TEXT CHECK (email IS NULL OR char_length(email) <= 255),
  category    TEXT NOT NULL CHECK (category IN ('billing', 'bug', 'privacy', 'withdrawal', 'other')),
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at TIMESTAMPTZ
);

-- Límite por usuario (count en la última hora).
CREATE INDEX IF NOT EXISTS support_messages_user_created_idx
  ON public.support_messages (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;
-- Límite por email de invitado (count en la última hora).
CREATE INDEX IF NOT EXISTS support_messages_email_created_idx
  ON public.support_messages (email, created_at DESC);
-- Cola del panel de admin.
CREATE INDEX IF NOT EXISTS support_messages_status_created_idx
  ON public.support_messages (status, created_at DESC);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_messages FROM anon, authenticated;
GRANT ALL ON public.support_messages TO service_role;

-- ===== 20261021000007_town_visits_default_off =====
-- Privacidad por defecto: las visitas al pueblo empiezan desactivadas para filas nuevas.
-- Las filas existentes no se tocan (cada usuario ya eligió o tenía el valor anterior).
DO $$
BEGIN
  IF to_regclass('public.town_settings') IS NOT NULL THEN
    ALTER TABLE public.town_settings ALTER COLUMN visits_enabled SET DEFAULT false;
  END IF;
END $$;

COMMIT;
