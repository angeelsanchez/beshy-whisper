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
