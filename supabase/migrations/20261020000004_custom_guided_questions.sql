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
