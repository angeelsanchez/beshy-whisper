-- Sapos (Brian Tracy, "Eat That Frog" + regla de 2 minutos de James Clear).
-- Ver docs/PLAN_PRODUCTO_V2.md §8 y src/lib/frogs.ts. Aditivo e idempotente.
-- RLS activo sin grants a anon/authenticated: todo el acceso pasa por las
-- rutas /api/frogs/** con supabaseAdmin (service_role), que verifican sesión,
-- propiedad y plan.

-- Un sapo por usuario y día. `first_step` es el paso de <= 2 minutos.
CREATE TABLE IF NOT EXISTS public.frogs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  frog_date DATE NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  first_step TEXT NOT NULL CHECK (char_length(first_step) BETWEEN 1 AND 140),
  barrier TEXT CHECK (barrier IS NULL OR barrier IN ('sin_inicio', 'enorme', 'miedo', 'aburrido', 'depende')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'first_step', 'done')),
  first_step_done_at TIMESTAMPTZ,
  done_at TIMESTAMPTZ,
  feeling TEXT CHECK (feeling IS NULL OR char_length(feeling) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT frogs_one_per_day UNIQUE (user_id, frog_date)
);

CREATE INDEX IF NOT EXISTS idx_frogs_user_date ON public.frogs (user_id, frog_date DESC);

-- Árbol de pasos (Plus). depth 1 = cuelga del sapo; máximo 3 niveles.
CREATE TABLE IF NOT EXISTS public.frog_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  frog_id UUID NOT NULL REFERENCES public.frogs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.frog_steps(id) ON DELETE CASCADE,
  depth SMALLINT NOT NULL CHECK (depth BETWEEN 1 AND 3),
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 140),
  done BOOLEAN NOT NULL DEFAULT false,
  done_at TIMESTAMPTZ,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_frog_steps_frog ON public.frog_steps (frog_id, position);

-- Sapo compartido (Pro): owner invita a un partner de hábito; al aceptar,
-- ambos ven el estado del sapo del otro. El contenido (título) solo se ve si
-- su dueño activa *_shares_content.
CREATE TABLE IF NOT EXISTS public.frog_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  owner_shares_content BOOLEAN NOT NULL DEFAULT false,
  partner_shares_content BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT frog_shares_no_self CHECK (owner_id <> partner_id)
);

-- Un solo sapo compartido por persona en cada lado; el cruce (ser owner en
-- una y partner en otra) lo impide src/lib/frogs-store.ts.
CREATE UNIQUE INDEX IF NOT EXISTS uq_frog_shares_owner ON public.frog_shares (owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_frog_shares_partner ON public.frog_shares (partner_id);

-- Recordatorio matinal (Plus). nudge_time en hora local del servidor
-- (Europe/Madrid), 'HH:MM'. last_nudged_on hace idempotente el cron.
CREATE TABLE IF NOT EXISTS public.frog_settings (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  nudge_enabled BOOLEAN NOT NULL DEFAULT false,
  nudge_time TEXT CHECK (nudge_time IS NULL OR nudge_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  last_nudged_on DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_frog_settings_enabled ON public.frog_settings (nudge_enabled) WHERE nudge_enabled;

ALTER TABLE public.frogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frog_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frog_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frog_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.frogs FROM anon, authenticated;
REVOKE ALL ON public.frog_steps FROM anon, authenticated;
REVOKE ALL ON public.frog_shares FROM anon, authenticated;
REVOKE ALL ON public.frog_settings FROM anon, authenticated;
