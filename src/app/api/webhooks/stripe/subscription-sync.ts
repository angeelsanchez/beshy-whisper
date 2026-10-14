import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { UUID_REGEX } from '@/lib/constants';
import {
  mapStripeSubscriptionStatus,
  resolvePlanCode,
  statusGrantsAccess,
  type PaidPlanCode,
} from '@/lib/billing-plans';
import type { SubscriptionStatus } from '@/lib/entitlements';

const MS_PER_SECOND = 1000;
const STRIPE_RESOURCE_MISSING = 'resource_missing';

export interface SyncRequest {
  readonly stripe: Stripe;
  readonly subscriptionId: string;
  /** `event.created` (seconds) of the webhook event that triggered the sync. */
  readonly eventCreated: number;
  /** Subscription carried by the event, used only if Stripe no longer has it. */
  readonly payload?: Stripe.Subscription;
  readonly userIdHint?: string | null;
  /** `customer.subscription.deleted`: the payload is terminal and authoritative. */
  readonly final?: boolean;
}

export type SyncOutcome = 'written' | 'stale' | 'ignored' | 'no_user' | 'not_found';

export interface SyncResult {
  readonly outcome: SyncOutcome;
  readonly userId: string | null;
  readonly status: SubscriptionStatus | null;
  readonly planCode: PaidPlanCode | null;
}

interface LoadedSubscription {
  readonly subscription: Stripe.Subscription;
  readonly live: boolean;
}

interface StoredSubscription {
  readonly stripe_subscription_id: string | null;
  readonly status: SubscriptionStatus;
  readonly last_event_created: number | string | null;
}

interface Snapshot {
  readonly subscriptionId: string;
  readonly status: SubscriptionStatus;
  readonly live: boolean;
  readonly final: boolean;
  readonly eventCreated: number;
}

export function validUserId(value: unknown): string | null {
  return typeof value === 'string' && UUID_REGEX.test(value) ? value : null;
}

export function idOf(ref: string | { readonly id: string } | null | undefined): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id;
}

function isResourceMissing(err: unknown): boolean {
  return typeof err === 'object' && err !== null && Reflect.get(err, 'code') === STRIPE_RESOURCE_MISSING;
}

function dbFailure(message: string, detail: string): Error {
  logger.error(message, { detail });
  return new Error(message);
}

/**
 * Event payloads can be stale (Stripe does not guarantee order and retries old
 * events), so the live subscription is the source of truth. A transient Stripe
 * error propagates and the webhook is retried.
 */
async function loadSubscription(request: SyncRequest): Promise<LoadedSubscription | null> {
  if (request.final && request.payload) return { subscription: request.payload, live: true };
  try {
    return { subscription: await request.stripe.subscriptions.retrieve(request.subscriptionId), live: true };
  } catch (err) {
    if (!isResourceMissing(err)) throw err;
    logger.warn('Stripe subscription not found; using event payload', { subscriptionId: request.subscriptionId });
    return request.payload ? { subscription: request.payload, live: false } : null;
  }
}

async function findUserIdBy(column: 'stripe_subscription_id' | 'stripe_customer_id', value: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from('subscriptions').select('user_id').eq(column, value).limit(1).maybeSingle();
  if (error) throw dbFailure('Error resolving user for Stripe subscription', error.message);
  return validUserId((data as { user_id?: unknown } | null)?.user_id);
}

async function resolveUserId(subscription: Stripe.Subscription, hint: string | null | undefined): Promise<string | null> {
  const direct = validUserId(hint) ?? validUserId(subscription.metadata?.user_id);
  if (direct) return direct;
  const bySubscription = await findUserIdBy('stripe_subscription_id', subscription.id);
  if (bySubscription) return bySubscription;
  const customerId = idOf(subscription.customer);
  return customerId ? findUserIdBy('stripe_customer_id', customerId) : null;
}

async function getStoredSubscription(userId: string): Promise<StoredSubscription | null> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('stripe_subscription_id, status, last_event_created')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw dbFailure('Error reading stored subscription', error.message);
  return (data as StoredSubscription | null) ?? null;
}

/**
 * - A snapshot without access never overwrites a row that belongs to another
 *   subscription or to an in-app trial/founder grant (e.g. an `incomplete`
 *   checkout must not wipe a running trial; a late event of an old
 *   subscription must not cancel the current one).
 * - Events older than the last one applied to the same subscription are skipped.
 * - Without a live read, a canceled subscription is never resurrected.
 */
function skipReason(stored: StoredSubscription | null, snapshot: Snapshot): SyncOutcome | null {
  const sameSubscription = stored?.stripe_subscription_id === snapshot.subscriptionId;
  if (!statusGrantsAccess(snapshot.status) && !sameSubscription) return 'ignored';
  if (!stored || !sameSubscription || snapshot.final) return null;

  const lastApplied = stored.last_event_created === null ? null : Number(stored.last_event_created);
  if (lastApplied !== null && snapshot.eventCreated < lastApplied) return 'stale';
  if (!snapshot.live && stored.status === 'canceled' && statusGrantsAccess(snapshot.status)) return 'stale';
  return null;
}

async function planFor(userId: string, subscription: Stripe.Subscription, status: SubscriptionStatus): Promise<PaidPlanCode | null> {
  if (!statusGrantsAccess(status)) return null;
  const planCode = await resolvePlanCode(subscription);
  if (!planCode) {
    logger.error('Could not resolve plan for Stripe subscription; not granting a paid plan', {
      userId,
      subscriptionId: subscription.id,
    });
    throw new Error('Unmapped Stripe price');
  }
  return planCode;
}

interface WriteInput {
  readonly userId: string;
  readonly subscription: Stripe.Subscription;
  readonly status: SubscriptionStatus;
  readonly planCode: PaidPlanCode | null;
  readonly eventCreated: number;
}

function toIso(seconds: number | null | undefined): string | null {
  return seconds ? new Date(seconds * MS_PER_SECOND).toISOString() : null;
}

async function writeSubscription(input: WriteInput): Promise<void> {
  const { subscription } = input;
  const { error } = await supabaseAdmin.from('subscriptions').upsert(
    {
      user_id: input.userId,
      plan_code: input.planCode ?? 'free',
      stripe_customer_id: idOf(subscription.customer),
      stripe_subscription_id: subscription.id,
      status: input.status,
      trial_end: toIso(subscription.trial_end),
      current_period_end: toIso(subscription.items?.data?.[0]?.current_period_end),
      cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
      last_event_created: input.eventCreated,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw dbFailure('Error upserting subscription from Stripe webhook', error.message);
}

/** Writes the current Stripe state of a subscription to `subscriptions`. Throws on any failure. */
export async function syncSubscription(request: SyncRequest): Promise<SyncResult> {
  const loaded = await loadSubscription(request);
  if (!loaded) return { outcome: 'not_found', userId: null, status: null, planCode: null };

  const { subscription, live } = loaded;
  const userId = await resolveUserId(subscription, request.userIdHint);
  if (!userId) {
    logger.error('Stripe subscription event missing user_id metadata', { subscriptionId: subscription.id });
    return { outcome: 'no_user', userId: null, status: null, planCode: null };
  }

  const status = mapStripeSubscriptionStatus(subscription.status);
  const planCode = await planFor(userId, subscription, status);
  const stored = await getStoredSubscription(userId);
  const skip = skipReason(stored, {
    subscriptionId: subscription.id,
    status,
    live,
    final: Boolean(request.final),
    eventCreated: request.eventCreated,
  });

  if (skip) {
    logger.info('Skipping Stripe subscription snapshot', { subscriptionId: subscription.id, reason: skip });
    return { outcome: skip, userId, status, planCode };
  }

  await writeSubscription({ userId, subscription, status, planCode, eventCreated: request.eventCreated });
  return { outcome: 'written', userId, status, planCode };
}
