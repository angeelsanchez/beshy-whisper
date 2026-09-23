-- Fase 3 del plan de MVP de monetización (docs/PLAN_MVP_MONETIZACION.md §8):
-- "implementation intentions" (Gollwitzer & Sheeran 2006, d=0.65). Columna
-- nullable y aditiva — los hábitos existentes se quedan sin ella; la ruta
-- POST /api/habits la exige para hábitos nuevos vía Zod, no vía NOT NULL,
-- para no romper filas ya existentes en producción cuando se aplique allí.
ALTER TABLE public.habits
  ADD COLUMN IF NOT EXISTS if_then_cue TEXT,
  ADD COLUMN IF NOT EXISTS if_then_action TEXT;
