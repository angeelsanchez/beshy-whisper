-- BESHY Whisper · bienvenida (onboarding) — generado 2026-10-21. Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente.
BEGIN;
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

COMMIT;
