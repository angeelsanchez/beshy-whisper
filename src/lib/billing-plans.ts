import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { STRIPE_PRICE_ID_REGEX } from '@/lib/constants';
import type { PlanCode } from '@/lib/pricing';
import type { SubscriptionStatus } from '@/lib/entitlements';

export type PaidPlanCode = Exclude<PlanCode, 'free'>;

const PAID_PLAN_CODES: readonly PaidPlanCode[] = ['plus', 'pro'];

const PRICE_COLUMNS = ['stripe_price_id_monthly', 'stripe_price_id_semiannual', 'stripe_price_id_annual'] as const;

export function asPaidPlanCode(value: unknown): PaidPlanCode | null {
  return PAID_PLAN_CODES.find((code) => code === value) ?? null;
}

function priceOf(subscription: Stripe.Subscription): Stripe.Price | null {
  return subscription.items?.data?.[0]?.price ?? null;
}

async function planCodeFromPlansTable(priceId: string): Promise<PaidPlanCode | null> {
  const filter = PRICE_COLUMNS.map((column) => `${column}.eq.${priceId}`).join(',');
  const { data, error } = await supabaseAdmin.from('plans').select('code').or(filter).maybeSingle();

  if (error) {
    logger.error('Error resolving plan from Stripe price', { priceId, detail: error.message });
    return null;
  }
  return asPaidPlanCode(data?.code);
}

/**
 * The plan comes from the price the customer is actually paying, so a
 * Plus→Pro switch made in the Stripe customer portal is reflected here.
 * Subscription metadata is only a last resort: it is set once at checkout
 * and never updated by the portal. Returns null rather than guessing, so
 * an unknown price never grants a paid plan.
 */
export async function resolvePlanCode(subscription: Stripe.Subscription): Promise<PaidPlanCode | null> {
  const price = priceOf(subscription);

  const fromPriceMetadata = asPaidPlanCode(price?.metadata?.plan_code);
  if (fromPriceMetadata) return fromPriceMetadata;

  if (price?.id && STRIPE_PRICE_ID_REGEX.test(price.id)) {
    const fromTable = await planCodeFromPlansTable(price.id);
    if (fromTable) return fromTable;
  }

  return asPaidPlanCode(subscription.metadata?.plan_code);
}

/**
 * Only trialing/active/past_due keep the paid plan (past_due is Stripe's dunning
 * grace period). `unpaid` and `incomplete_expired` are dead subscriptions; an
 * `incomplete` one was never paid and a `paused` one is not being charged.
 */
const STRIPE_STATUS_MAP: Readonly<Record<Stripe.Subscription.Status, SubscriptionStatus>> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  canceled: 'canceled',
  unpaid: 'canceled',
  incomplete_expired: 'canceled',
  incomplete: 'none',
  paused: 'none',
};

const ACCESS_STATUSES: readonly SubscriptionStatus[] = ['trialing', 'active', 'past_due'];

function isStripeStatus(value: string): value is Stripe.Subscription.Status {
  return Object.prototype.hasOwnProperty.call(STRIPE_STATUS_MAP, value);
}

/** Unknown future statuses fail closed: no paid access. */
export function mapStripeSubscriptionStatus(status: string): SubscriptionStatus {
  return isStripeStatus(status) ? STRIPE_STATUS_MAP[status] : 'none';
}

export function statusGrantsAccess(status: SubscriptionStatus): boolean {
  return ACCESS_STATUSES.includes(status);
}
