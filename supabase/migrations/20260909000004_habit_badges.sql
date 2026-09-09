-- IMPORTANT — this is NOT documentation-only, unlike the sibling migrations
-- committed alongside it. Verified live via the PostgREST endpoint on
-- 2026-09-09: `public.habit_badges` DOES NOT EXIST in production
-- (`relation "public.habit_badges" does not exist`, code 42P01), even though
-- two shipped routes depend on it and are presumably failing/no-op right now:
--   - GET  /api/habits/badges       (src/app/api/habits/badges/route.ts)
--   - POST /api/cron/check-badges   (src/app/api/cron/check-badges/route.ts)
-- Schema below is reverse-engineered from those two route handlers (columns,
-- types and the badge_type/thresholds they use), not from an existing table.
-- This is a genuinely new, additive CREATE TABLE — flag to Carlos: the cron
-- and the badges endpoint have likely been silently broken since they were
-- deployed.

CREATE TABLE IF NOT EXISTS public.habit_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  habit_id UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL CHECK (badge_type IN ('building', 'identity')),
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT habit_badges_unique_type UNIQUE (habit_id, user_id, badge_type)
);

CREATE INDEX IF NOT EXISTS idx_habit_badges_user_active
  ON public.habit_badges(user_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_habit_badges_habit ON public.habit_badges(habit_id);
