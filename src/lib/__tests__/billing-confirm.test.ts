import { describe, it, expect, vi, beforeEach } from 'vitest';
import type Stripe from 'stripe';

const { mockSync } = vi.hoisted(() => ({ mockSync: vi.fn() }));

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/app/api/webhooks/stripe/subscription-sync', () => ({
  syncSubscription: (...args: unknown[]) => mockSync(...args),
  idOf: (ref: string | { id: string } | null | undefined) => (ref ? (typeof ref === 'string' ? ref : ref.id) : null),
}));

import {
  checkoutBelongsTo,
  confirmCheckout,
  confirmCheckoutSchema,
  periodEndIso,
} from '@/lib/billing-confirm';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '660e8400-e29b-41d4-a716-446655440001';
const SESSION_ID = 'cs_test_a1B2c3';
const CREATED = 1_760_000_000;
const PERIOD_END = 1_762_592_000;

function subscription(periodEnd: number | undefined = PERIOD_END): Stripe.Subscription {
  return { id: 'sub_1', items: { data: periodEnd ? [{ current_period_end: periodEnd }] : [] } } as unknown as Stripe.Subscription;
}

function checkout(overrides: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return {
    id: SESSION_ID,
    mode: 'subscription',
    status: 'complete',
    created: CREATED,
    client_reference_id: USER_ID,
    metadata: { user_id: USER_ID },
    subscription: subscription(),
    ...overrides,
  } as Stripe.Checkout.Session;
}

function stripeReturning(retrieve: ReturnType<typeof vi.fn>): Stripe {
  return { checkout: { sessions: { retrieve } } } as unknown as Stripe;
}

function run(retrieve: ReturnType<typeof vi.fn>) {
  return confirmCheckout({ stripe: stripeReturning(retrieve), sessionId: SESSION_ID, userId: USER_ID });
}

const ACTIVE_SYNC = { outcome: 'written', userId: USER_ID, status: 'active', planCode: 'plus' };

beforeEach(() => {
  vi.clearAllMocks();
  mockSync.mockResolvedValue(ACTIVE_SYNC);
});

describe('confirmCheckoutSchema', () => {
  it('accepts Stripe checkout session ids', () => {
    expect(confirmCheckoutSchema.safeParse({ sessionId: 'cs_live_Abc_123' }).success).toBe(true);
  });

  it.each([
    ['another prefix', 'pi_123'],
    ['the unreplaced placeholder', '{CHECKOUT_SESSION_ID}'],
    ['path characters', 'cs_test/../x'],
    ['an empty id', 'cs_'],
    ['an oversized id', `cs_${'a'.repeat(300)}`],
  ])('rejects %s', (_label, sessionId) => {
    expect(confirmCheckoutSchema.safeParse({ sessionId }).success).toBe(false);
  });
});

describe('checkoutBelongsTo', () => {
  it('requires every stamped owner id to match', () => {
    expect(checkoutBelongsTo(checkout(), USER_ID)).toBe(true);
    expect(checkoutBelongsTo(checkout({ metadata: { user_id: OTHER_ID } }), USER_ID)).toBe(false);
    expect(checkoutBelongsTo(checkout({ client_reference_id: OTHER_ID }), USER_ID)).toBe(false);
  });

  it('accepts either id alone', () => {
    expect(checkoutBelongsTo(checkout({ metadata: null }), USER_ID)).toBe(true);
    expect(checkoutBelongsTo(checkout({ client_reference_id: null }), USER_ID)).toBe(true);
  });

  it('rejects a session without any owner id', () => {
    expect(checkoutBelongsTo(checkout({ client_reference_id: null, metadata: { user_id: '' } }), USER_ID)).toBe(false);
  });
});

describe('periodEndIso', () => {
  it('converts the first item period end to ISO', () => {
    expect(periodEndIso(subscription())).toBe(new Date(PERIOD_END * 1000).toISOString());
  });

  it('returns null without a subscription or items', () => {
    expect(periodEndIso(undefined)).toBeNull();
    expect(periodEndIso(subscription(0))).toBeNull();
  });
});

describe('confirmCheckout', () => {
  it('syncs the subscription with the webhook sync and returns the active plan', async () => {
    const retrieve = vi.fn().mockResolvedValue(checkout());
    const result = await run(retrieve);

    expect(retrieve).toHaveBeenCalledWith(SESSION_ID, { expand: ['subscription'] });
    expect(mockSync).toHaveBeenCalledWith(
      expect.objectContaining({ subscriptionId: 'sub_1', eventCreated: CREATED, userIdHint: USER_ID, payload: subscription() })
    );
    expect(result).toEqual({
      kind: 'active',
      planCode: 'plus',
      status: 'active',
      currentPeriodEnd: new Date(PERIOD_END * 1000).toISOString(),
    });
  });

  it('is idempotent: a snapshot the webhook already applied still reports the plan', async () => {
    mockSync.mockResolvedValue({ ...ACTIVE_SYNC, outcome: 'stale', status: 'trialing', planCode: 'pro' });
    const result = await run(vi.fn().mockResolvedValue(checkout()));
    expect(result).toMatchObject({ kind: 'active', planCode: 'pro', status: 'trialing' });
  });

  it('handles a non-expanded subscription id without a period end', async () => {
    const result = await run(vi.fn().mockResolvedValue(checkout({ subscription: 'sub_1' })));
    expect(mockSync).toHaveBeenCalledWith(expect.objectContaining({ subscriptionId: 'sub_1', payload: undefined }));
    expect(result).toMatchObject({ kind: 'active', currentPeriodEnd: null });
  });

  it('returns not_found when Stripe has no such session', async () => {
    const retrieve = vi.fn().mockRejectedValue(Object.assign(new Error('No such session'), { code: 'resource_missing' }));
    expect(await run(retrieve)).toEqual({ kind: 'not_found' });
  });

  it('rethrows other Stripe errors', async () => {
    await expect(run(vi.fn().mockRejectedValue(new Error('network')))).rejects.toThrow('network');
  });

  it('returns not_found for non-subscription sessions', async () => {
    expect(await run(vi.fn().mockResolvedValue(checkout({ mode: 'payment' })))).toEqual({ kind: 'not_found' });
  });

  it('refuses a session owned by another user without syncing', async () => {
    const result = await run(vi.fn().mockResolvedValue(checkout({ client_reference_id: OTHER_ID })));
    expect(result).toEqual({ kind: 'forbidden' });
    expect(mockSync).not.toHaveBeenCalled();
  });

  it('reports an expired session', async () => {
    expect(await run(vi.fn().mockResolvedValue(checkout({ status: 'expired' })))).toEqual({ kind: 'expired' });
  });

  it('is pending while the session is open or has no subscription yet', async () => {
    expect(await run(vi.fn().mockResolvedValue(checkout({ status: 'open' })))).toEqual({ kind: 'pending' });
    expect(await run(vi.fn().mockResolvedValue(checkout({ subscription: null })))).toEqual({ kind: 'pending' });
    expect(mockSync).not.toHaveBeenCalled();
  });

  it.each([
    ['the subscription is still incomplete', { status: 'none', planCode: null }],
    ['the sync found no subscription', { outcome: 'not_found', userId: null, status: null, planCode: null }],
    ['the sync resolved another user', { userId: OTHER_ID }],
    ['the status grants no access', { status: 'canceled' }],
  ])('is pending when %s', async (_label, sync) => {
    mockSync.mockResolvedValue({ ...ACTIVE_SYNC, ...sync });
    expect(await run(vi.fn().mockResolvedValue(checkout()))).toEqual({ kind: 'pending' });
  });

  it('propagates sync failures', async () => {
    mockSync.mockRejectedValue(new Error('db down'));
    await expect(run(vi.fn().mockResolvedValue(checkout()))).rejects.toThrow('db down');
  });
});
