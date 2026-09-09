-- Fase 2 del plan de MVP de monetización: cimientos de planes, suscripciones,
-- config de producto, fundadores y eventos. Puramente aditivo: tablas nuevas,
-- ninguna existente se toca. No aplicado todavía contra producción — ver nota
-- de acceso en docs/RUNBOOK_STG.md; aplicar a mano desde el SQL Editor de
-- Supabase junto con las migraciones 20260909000001-000004.

CREATE TABLE IF NOT EXISTS public.plans (
  code TEXT PRIMARY KEY CHECK (code IN ('free', 'plus', 'pro')),
  name TEXT NOT NULL,
  stripe_price_id_monthly TEXT,
  stripe_price_id_semiannual TEXT,
  stripe_price_id_annual TEXT,
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.plans (code, name)
VALUES ('free', 'Base'), ('plus', 'Plus'), ('pro', 'Pro')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL DEFAULT 'free' REFERENCES public.plans(code),
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'none'
    CHECK (status IN ('none', 'trialing', 'active', 'past_due', 'canceled')),
  trial_end TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer
  ON public.subscriptions(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_subscription
  ON public.subscriptions(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.app_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_config (key, value) VALUES
  ('founders_cap', '25'),
  ('founders_enabled', 'true'),
  ('trial_days', '14')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.founders (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  position INTEGER NOT NULL UNIQUE,
  activated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotencia de webhooks de Stripe: un evento puede reintentarse, esta
-- tabla evita procesarlo dos veces.
CREATE TABLE IF NOT EXISTS public.stripe_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  props JSONB NOT NULL DEFAULT '{}'::jsonb,
  app_env TEXT NOT NULL DEFAULT 'production',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_events_name_created
  ON public.product_events(name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_events_user
  ON public.product_events(user_id) WHERE user_id IS NOT NULL;

-- No RLS en ninguna de estas tablas: se acceden exclusivamente vía
-- supabaseAdmin en API routes, mismo patrón que habit_links/habit_levels.

-- Concede plaza de fundador de forma atómica: bloquea la fila de
-- app_config.founders_cap (SELECT ... FOR UPDATE) para serializar
-- solicitudes concurrentes, cuenta las plazas ya asignadas dentro de la
-- misma transacción y solo entonces inserta. Devuelve granted=false si ya
-- no quedan plazas, si el usuario ya es fundador, o si founders_enabled=false.
CREATE OR REPLACE FUNCTION public.grant_founder_if_available(p_user_id UUID)
RETURNS TABLE(granted BOOLEAN, "position" INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cap INTEGER;
  v_enabled BOOLEAN;
  v_count INTEGER;
  v_next_position INTEGER;
BEGIN
  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = p_user_id) THEN
    RETURN QUERY SELECT false, f.position FROM public.founders f WHERE f.user_id = p_user_id;
    RETURN;
  END IF;

  SELECT (value #>> '{}')::boolean INTO v_enabled
  FROM public.app_config WHERE key = 'founders_enabled' FOR UPDATE;

  IF v_enabled IS NOT TRUE THEN
    RETURN QUERY SELECT false, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT (value #>> '{}')::integer INTO v_cap
  FROM public.app_config WHERE key = 'founders_cap' FOR UPDATE;

  SELECT count(*) INTO v_count FROM public.founders;

  IF v_count >= v_cap THEN
    RETURN QUERY SELECT false, NULL::INTEGER;
    RETURN;
  END IF;

  v_next_position := v_count + 1;

  INSERT INTO public.founders (user_id, position) VALUES (p_user_id, v_next_position);

  RETURN QUERY SELECT true, v_next_position;
END;
$$;
