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
