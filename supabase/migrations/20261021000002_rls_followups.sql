-- ===================================================================
-- RLS follow-up de 20261014000002_rls_hardening.sql
--
-- Problema: rls_hardening borra TODAS las políticas de `entries` y recrea
-- `entries_select_public` sin la condición `hidden_at IS NULL` que añadió
-- 20261020000001_user_safety.sql. En STG/PROD user_safety se aplica ANTES que
-- rls_hardening (supabase/APLICAR_STG.sql), así que tras el hardening los
-- whispers ocultados por moderación volverían a ser legibles con la anon key
-- (feed, canal realtime public:entries, perfil, objectives y
-- entry_habit_snapshots, cuyas políticas consultan entries como anon).
--
-- Esta migración deja la política en su forma final sea cual sea el orden en
-- que se aplicaron las dos anteriores. Aditiva e idempotente: se puede repetir.
-- No usa BEGIN/COMMIT propio (el SQL Editor y `supabase db push` ya envuelven).
-- ===================================================================

-- Por si user_safety aún no se aplicó en este entorno (misma sentencia, no-op si existe).
ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ;

DROP POLICY IF EXISTS entries_select_public ON public.entries;
CREATE POLICY entries_select_public ON public.entries
  FOR SELECT TO anon, authenticated
  USING ((is_private = false OR is_private IS NULL) AND hidden_at IS NULL);

NOTIFY pgrst, 'reload schema';
