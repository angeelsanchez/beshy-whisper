-- Fase 5 del plan MVP: afiliados (comisión en efectivo, solo autónomos/agencias
-- con factura) y referidos de usuarios (recompensa en especie: 1 mes de Plus por
-- amigo activado, máximo 6 al año). Puramente aditivo: solo tablas nuevas.
-- Sin RLS: acceso exclusivo vía supabaseAdmin en API routes (mismo patrón que
-- plans/subscriptions).

CREATE TABLE IF NOT EXISTS public.affiliates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT,
  commission_pct NUMERIC(5, 2) NOT NULL DEFAULT 10
    CHECK (commission_pct >= 0 AND commission_pct <= 100),
  is_business BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.referral_codes (
  code TEXT PRIMARY KEY CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('affiliate', 'user')),
  affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  stripe_promotion_code_id TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT referral_codes_owner_consistency CHECK (
    (owner_type = 'affiliate' AND affiliate_id IS NOT NULL AND user_id IS NULL)
    OR (owner_type = 'user' AND user_id IS NOT NULL AND affiliate_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_referral_codes_one_per_user
  ON public.referral_codes(user_id) WHERE owner_type = 'user';
CREATE INDEX IF NOT EXISTS idx_referral_codes_affiliate
  ON public.referral_codes(affiliate_id) WHERE affiliate_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL REFERENCES public.referral_codes(code),
  referred_user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  attributed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  converted_at TIMESTAMPTZ,
  stripe_subscription_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_referrals_code ON public.referrals(code);
CREATE INDEX IF NOT EXISTS idx_referrals_subscription
  ON public.referrals(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.referral_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  referral_id UUID NOT NULL UNIQUE REFERENCES public.referrals(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL DEFAULT 'plus' REFERENCES public.plans(code),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_referral_rewards_user_window
  ON public.referral_rewards(user_id, ends_at DESC);

CREATE TABLE IF NOT EXISTS public.affiliate_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES public.affiliates(id),
  referral_id UUID NOT NULL REFERENCES public.referrals(id),
  stripe_invoice_id TEXT NOT NULL UNIQUE,
  net_amount_cents INTEGER NOT NULL CHECK (net_amount_cents >= 0),
  commission_cents INTEGER NOT NULL CHECK (commission_cents >= 0),
  clawback_cents INTEGER NOT NULL DEFAULT 0 CHECK (clawback_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'eur',
  period TEXT NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_period
  ON public.affiliate_commissions(affiliate_id, period);

CREATE TABLE IF NOT EXISTS public.affiliate_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES public.affiliates(id),
  period TEXT NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'invoiced', 'paid')),
  invoice_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (affiliate_id, period)
);
