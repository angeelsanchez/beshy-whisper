import type Stripe from 'stripe';
import { z } from 'zod';
import { statusGrantsAccess, type PaidPlanCode } from '@/lib/billing-plans';
import type { SubscriptionStatus } from '@/lib/entitlements';
import { idOf, syncSubscription } from '@/app/api/webhooks/stripe/subscription-sync';

const MS_PER_SECOND = 1000;
const STRIPE_RESOURCE_MISSING = 'resource_missing';
const CHECKOUT_SESSION_ID_MAX_LENGTH = 255;
const CHECKOUT_SESSION_ID_PATTERN = /^cs_[A-Za-z0-9_]+$/;

export const confirmCheckoutSchema = z.object({
  sessionId: z.string().max(CHECKOUT_SESSION_ID_MAX_LENGTH).regex(CHECKOUT_SESSION_ID_PATTERN),
});

export type ConfirmCheckoutInput = z.infer<typeof confirmCheckoutSchema>;

export interface ConfirmCheckoutRequest {
  readonly stripe: Stripe;
  readonly sessionId: string;
  readonly userId: string;
}

export type ConfirmCheckoutOutcome =
  | {
      readonly kind: 'active';
      readonly planCode: PaidPlanCode;
      readonly status: SubscriptionStatus;
      readonly currentPeriodEnd: string | null;
    }
  | { readonly kind: 'pending' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'expired' };

const PENDING: ConfirmCheckoutOutcome = { kind: 'pending' };

function isResourceMissing(err: unknown): boolean {
  return typeof err === 'object' && err !== null && Reflect.get(err, 'code') === STRIPE_RESOURCE_MISSING;
}

async function retrieveCheckoutSession(stripe: Stripe, sessionId: string): Promise<Stripe.Checkout.Session | null> {
  try {
    return await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription'] });
  } catch (err) {
    if (isResourceMissing(err)) return null;
    throw err;
  }
}

/** Every owner id we stamped on the session (client_reference_id, metadata.user_id) must be the caller. */
export function checkoutBelongsTo(checkout: Stripe.Checkout.Session, userId: string): boolean {
  const owners = [checkout.client_reference_id, checkout.metadata?.user_id].filter(
    (value): value is string => typeof value === 'string' && value !== ''
  );
  return owners.length > 0 && owners.every((owner) => owner === userId);
}

function expandedSubscription(checkout: Stripe.Checkout.Session): Stripe.Subscription | undefined {
  return typeof checkout.subscription === 'object' && checkout.subscription !== null ? checkout.subscription : undefined;
}

export function periodEndIso(subscription: Stripe.Subscription | undefined): string | null {
  const seconds = subscription?.items?.data?.[0]?.current_period_end;
  return seconds ? new Date(seconds * MS_PER_SECOND).toISOString() : null;
}

/**
 * Writes the subscription now instead of waiting for the webhook, reusing the
 * webhook's own sync so both paths stay idempotent. `checkout.created` comes
 * from Stripe's clock and precedes every event of this subscription, so this
 * write never makes a later webhook event look stale.
 */
export async function confirmCheckout(request: ConfirmCheckoutRequest): Promise<ConfirmCheckoutOutcome> {
  const checkout = await retrieveCheckoutSession(request.stripe, request.sessionId);
  if (!checkout || checkout.mode !== 'subscription') return { kind: 'not_found' };
  if (!checkoutBelongsTo(checkout, request.userId)) return { kind: 'forbidden' };
  if (checkout.status === 'expired') return { kind: 'expired' };

  const subscriptionId = idOf(checkout.subscription);
  if (checkout.status !== 'complete' || !subscriptionId) return PENDING;

  const subscription = expandedSubscription(checkout);
  const result = await syncSubscription({
    stripe: request.stripe,
    subscriptionId,
    eventCreated: checkout.created,
    payload: subscription,
    userIdHint: request.userId,
  });

  if (result.userId !== request.userId || !result.status || !result.planCode || !statusGrantsAccess(result.status)) {
    return PENDING;
  }

  return { kind: 'active', planCode: result.planCode, status: result.status, currentPeriodEnd: periodEndIso(subscription) };
}
