-- BESHY Whisper · Pueblo a tinta (generado 2026-10-21). Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente.
BEGIN;
-- «Pueblo a tinta» v1 (docs/PLAN_PRODUCTO_V2.md §2).
-- El pueblo NO se guarda: src/lib/town.ts lo deriva de focus_sessions
-- (minutos válidos por tipo), frogs (sapos comidos) y habit_logs. Aquí solo
-- vive lo que no se puede derivar: ajustes del pueblo y notas de visita.
-- RLS activo sin grants a anon/authenticated: todo pasa por /api/town/**
-- con supabaseAdmin (service_role). Aditivo e idempotente.

CREATE TABLE IF NOT EXISTS public.town_settings (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  -- Nombre del pueblo (Pro).
  name TEXT CHECK (name IS NULL OR char_length(name) BETWEEN 1 AND 40),
  -- Modo papel: oculta el pueblo en toda la app.
  paper_mode BOOLEAN NOT NULL DEFAULT false,
  -- Día de descanso elegido (0 = domingo … 6 = sábado). Nada se marchita.
  rest_weekday SMALLINT CHECK (rest_weekday IS NULL OR rest_weekday BETWEEN 0 AND 6),
  -- Visitas de amigos con follow mutuo (por defecto sí).
  visits_enabled BOOLEAN NOT NULL DEFAULT true,
  -- Barrio elegido en Base (NULL = el que más minutos tiene).
  base_district TEXT CHECK (base_district IS NULL OR base_district IN ('lectura', 'estudio', 'trabajo', 'creacion', 'otro')),
  base_district_changed_at TIMESTAMPTZ,
  -- Parcela elegida por edificio (Pro): {"biblioteca": 3, ...}. Se valida en servidor.
  layout JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(layout) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Buzón: una nota corta por visitante, pueblo y día. Sin likes ni contadores.
CREATE TABLE IF NOT EXISTS public.town_visit_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  note_date DATE NOT NULL,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 140),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT town_visit_notes_no_self CHECK (owner_id <> author_id),
  CONSTRAINT town_visit_notes_one_per_day UNIQUE (owner_id, author_id, note_date)
);

CREATE INDEX IF NOT EXISTS idx_town_visit_notes_owner_created
  ON public.town_visit_notes (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_town_visit_notes_author
  ON public.town_visit_notes (author_id);

-- Agregados para derivar el pueblo sin traer todas las sesiones al servidor.
-- Por tipo: minutos válidos de sesiones terminadas y estado de la última
-- sesión cerrada (para el andamio: abandonar nunca destruye nada).
CREATE OR REPLACE FUNCTION public.town_focus_totals(p_user_id UUID)
RETURNS TABLE (kind TEXT, minutes BIGINT, last_closed_status TEXT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT fs.kind,
         COALESCE(SUM(fs.valid_minutes) FILTER (WHERE fs.status = 'finished'), 0)::BIGINT AS minutes,
         (ARRAY_AGG(fs.status ORDER BY fs.started_at DESC))[1] AS last_closed_status
  FROM public.focus_sessions fs
  WHERE fs.user_id = p_user_id
    AND fs.status IN ('finished', 'abandoned')
  GROUP BY fs.kind;
$$;

-- Días distintos (hora de Madrid) con al menos un minuto válido. No es una
-- racha: no se rompe, solo suma.
CREATE OR REPLACE FUNCTION public.town_focus_days(p_user_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COUNT(DISTINCT (fs.started_at AT TIME ZONE 'Europe/Madrid')::DATE)::INTEGER
  FROM public.focus_sessions fs
  WHERE fs.user_id = p_user_id
    AND fs.status = 'finished'
    AND fs.valid_minutes > 0;
$$;

ALTER TABLE public.town_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.town_visit_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.town_settings FROM anon, authenticated;
REVOKE ALL ON public.town_visit_notes FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.town_focus_totals(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.town_focus_days(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.town_focus_totals(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.town_focus_days(UUID) TO service_role;

COMMIT;
