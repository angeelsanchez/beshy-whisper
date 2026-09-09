-- Documents the `notifications` table, which exists live in production since
-- before migrations were tracked (RLS + policies for it already shipped in
-- 20250804000011_reenable_rls_with_service_role.sql, but no CREATE TABLE was
-- ever committed). This statement is a no-op against the current database;
-- it exists so `notifications` can be recreated from scratch in a fresh
-- (e.g. staging) Supabase project. Schema reverse-engineered via the
-- PostgREST OpenAPI introspection endpoint on 2026-09-09, matches production.
--
-- IMPORTANT: RLS is intentionally NOT (re)enabled here — it is already live
-- on production (see 20250804000011). Re-running ENABLE ROW LEVEL SECURITY /
-- CREATE POLICY against that database would be a harmless no-op / error on
-- the policies, so they are deliberately omitted from this file. A fresh
-- database applying every migration in order will still end up with RLS
-- disabled on this table, matching the newer server-only tables in this
-- schema (habit_links, habit_levels, entry_habit_snapshots) — those are
-- accessed exclusively through supabaseAdmin in API routes.

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data JSONB,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id) WHERE read_at IS NULL;
