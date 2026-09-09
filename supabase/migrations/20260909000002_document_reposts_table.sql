-- Documents the `reposts` table, which already exists live but has no
-- CREATE TABLE in tracked migrations. No-op against the current database;
-- lets a fresh (staging) project be built from these migrations alone.
-- Schema reverse-engineered via PostgREST OpenAPI introspection, 2026-09-09.
-- No RLS: accessed exclusively through supabaseAdmin (src/app/api/reposts/*),
-- same convention as habit_links / habit_levels.

-- No UNIQUE(user_id, entry_id) here: not confirmed in the live schema via
-- introspection, and the toggle logic in src/app/api/reposts/route.ts already
-- checks existence before inserting. Adding a constraint not present in
-- production would make this migration not a strict no-op.
CREATE TABLE IF NOT EXISTS public.reposts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  entry_id UUID NOT NULL REFERENCES public.entries(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reposts_entry ON public.reposts(entry_id);
CREATE INDEX IF NOT EXISTS idx_reposts_user ON public.reposts(user_id);
