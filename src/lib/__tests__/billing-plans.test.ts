import { describe, it, expect, vi, beforeEach } from 'vitest';
import type Stripe from 'stripe';

const { mockLogger, state, mockOr } = vi.hoisted(() => ({
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  state: { plansResult: { data: null as unknown, error: null as unknown } },
  mockOr: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      or: mockOr.mockImplementation(function (this: unknown) {
        return this;
      }),
      maybeSingle: vi.fn().mockImplementation(() => Promise.resolve(state.plansResult)),
    })),
  },
}));

import { asPaidPlanCode, mapStripeSubscriptionStatus, resolvePlanCode, statusGrantsAccess } from '../billing-plans';

function subscription(opts: {
  priceId?: string;
  priceMetadata?: Record<string, string>;
  subscriptionMetadata?: Record<string, string>;
  withItem?: boolean;
}): Stripe.Subscription {
  const items = opts.withItem === false
    ? { data: [] }
    : { data: [{ price: { id: opts.priceId ?? 'price_abc123', metadata: opts.priceMetadata ?? {} } }] };
  return { id: 'sub_1', items, metadata: opts.subscriptionMetadata ?? {} } as unknown as Stripe.Subscription;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.plansResult = { data: null, error: null };
});

describe('asPaidPlanCode', () => {
  it('accepts only paid plan codes', () => {
    expect(asPaidPlanCode('plus')).toBe('plus');
    expect(asPaidPlanCode('pro')).toBe('pro');
    expect(asPaidPlanCode('free')).toBeNull();
    expect(asPaidPlanCode('admin')).toBeNull();
    expect(asPaidPlanCode(undefined)).toBeNull();
  });
});

describe('resolvePlanCode', () => {
  it('prefers the plan code stored on the price metadata', async () => {
    const result = await resolvePlanCode(
      subscription({ priceMetadata: { plan_code: 'pro' }, subscriptionMetadata: { plan_code: 'plus' } })
    );
    expect(result).toBe('pro');
    expect(mockOr).not.toHaveBeenCalled();
  });

  it('falls back to the plans table by price id, matching every interval column', async () => {
    state.plansResult = { data: { code: 'plus' }, error: null };
    const result = await resolvePlanCode(subscription({ priceId: 'price_XYZ9' }));
    expect(result).toBe('plus');
    expect(mockOr).toHaveBeenCalledWith(
      'stripe_price_id_monthly.eq.price_XYZ9,stripe_price_id_semiannual.eq.price_XYZ9,stripe_price_id_annual.eq.price_XYZ9'
    );
  });

  it('logs a table error and falls back to subscription metadata', async () => {
    state.plansResult = { data: null, error: { message: 'boom' } };
    const result = await resolvePlanCode(subscription({ subscriptionMetadata: { plan_code: 'plus' } }));
    expect(result).toBe('plus');
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Error resolving plan from Stripe price',
      expect.objectContaining({ priceId: 'price_abc123', detail: 'boom' })
    );
  });

  it('never queries the table with a malformed price id', async () => {
    const result = await resolvePlanCode(
      subscription({ priceId: 'price_x,code.eq.pro', subscriptionMetadata: { plan_code: 'plus' } })
    );
    expect(mockOr).not.toHaveBeenCalled();
    expect(result).toBe('plus');
  });

  it('uses subscription metadata when there is no price item', async () => {
    const result = await resolvePlanCode(subscription({ withItem: false, subscriptionMetadata: { plan_code: 'pro' } }));
    expect(result).toBe('pro');
  });

  it('returns null instead of guessing a paid plan', async () => {
    state.plansResult = { data: { code: 'free' }, error: null };
    expect(await resolvePlanCode(subscription({}))).toBeNull();
    expect(await resolvePlanCode(subscription({ withItem: false }))).toBeNull();
  });
});

describe('mapStripeSubscriptionStatus', () => {
  it.each([
    ['trialing', 'trialing'],
    ['active', 'active'],
    ['past_due', 'past_due'],
    ['canceled', 'canceled'],
    ['unpaid', 'canceled'],
    ['incomplete_expired', 'canceled'],
    ['incomplete', 'none'],
    ['paused', 'none'],
    ['some_future_status', 'none'],
    ['toString', 'none'],
  ])('maps %s to %s', (stripeStatus, expected) => {
    expect(mapStripeSubscriptionStatus(stripeStatus)).toBe(expected);
  });
});

describe('statusGrantsAccess', () => {
  it('grants access only while trialing, active or in the past_due grace period', () => {
    expect(statusGrantsAccess('trialing')).toBe(true);
    expect(statusGrantsAccess('active')).toBe(true);
    expect(statusGrantsAccess('past_due')).toBe(true);
    expect(statusGrantsAccess('canceled')).toBe(false);
    expect(statusGrantsAccess('none')).toBe(false);
  });
});
