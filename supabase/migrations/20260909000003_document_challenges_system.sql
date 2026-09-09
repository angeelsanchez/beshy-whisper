-- Documents `challenges` and `challenge_entries`, which already exist live
-- but have no CREATE TABLE in tracked migrations. No-op against the current
-- database; lets a fresh (staging) project be built from these migrations
-- alone. Schema reverse-engineered via PostgREST OpenAPI introspection,
-- 2026-09-09. No RLS: creation is admin-only, joining is server-enforced
-- via supabaseAdmin, same convention as habit_links / habit_levels.

CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  theme TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.challenge_entries (
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  entry_id UUID NOT NULL REFERENCES public.entries(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (challenge_id, entry_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_entries_user ON public.challenge_entries(user_id);
