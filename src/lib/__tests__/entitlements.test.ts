import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.hoisted(() => vi.fn());
const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
const mockTrack = vi.hoisted(() => vi.fn());
const mockInsert = vi.hoisted(() => vi.fn());

vi.mock('@/lib/product-events', () => ({ track: mockTrack }));

const mockHasActiveReferralReward = vi.hoisted(() => vi.fn());
vi.mock('@/lib/referral-rewards', () => ({ hasActiveReferralReward: mockHasActiveReferralReward }));

const tableResponses = vi.hoisted(() => ({
  founders: { maybeSingle: { data: null as unknown, error: null as unknown } },
  subscriptions: { maybeSingle: { data: null as unknown, error: null as unknown } },
  app_config: { maybeSingle: { data: null as unknown, error: null as unknown } },
  insert: { error: null as unknown },
  product_events: { data: [] as unknown[], error: null as unknown },
}));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: vi.fn((table: 'founders' | 'subscriptions' | 'app_config' | 'product_events') => table === 'product_events'
      ? (() => {
          const chain: Record<string, unknown> = {};
          chain.select = vi.fn(() => chain);
          chain.eq = vi.fn(() => chain);
          chain.limit = vi.fn().mockResolvedValue(tableResponses.product_events);
          return chain;
        })()
      : ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue(tableResponses[table].maybeSingle),
        })),
      })),
      insert: mockInsert.mockImplementation(() => Promise.resolve(tableResponses.insert)),
    })),
    rpc: mockRpc,
  },
}));

import {
  getEntitlements,
  getActivePlan,
  getMaxActiveHabits,
  getMaxActiveManifestations,
  requireMinPlan,
  activateUserIfNeeded,
  getTrialDays,
  BASE_MAX_ACTIVE_HABITS,
  BASE_MAX_ACTIVE_MANIFESTATIONS,
  PLUS_MAX_ACTIVE_HABITS,
  PLUS_GRANDFATHER_CUTOFF,
  HABIT_LINK_LIMITS,
  STATS_WINDOW_DAYS,
  isPlusGrandfathered,
  getMaxHabitLinks,
  getStatsWindowDays,
  statsWindowStartDate,
  clampFromDate,
  getPlanSummary,
} from '../entitlements';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function setFounder(data: unknown, error: unknown = null) {
  tableResponses.founders.maybeSingle = { data, error };
}

function setSubscription(data: unknown, error: unknown = null) {
  tableResponses.subscriptions.maybeSingle = { data, error };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockHasActiveReferralReward.mockResolvedValue(false);
  setFounder(null);
  setSubscription(null);
  setAppConfig(null);
  tableResponses.insert = { error: null };
});

function setAppConfig(data: unknown, error: unknown = null) {
  tableResponses.app_config.maybeSingle = { data, error };
}

const DAY_MS = 24 * 60 * 60 * 1000;

function insertedTrialDays(): number {
  const row = mockInsert.mock.calls[0][0] as { trial_end: string };
  return Math.round((new Date(row.trial_end).getTime() - Date.now()) / DAY_MS);
}

describe('getTrialDays', () => {
  it('returns the configured numeric value', async () => {
    setAppConfig({ value: 21 });
    expect(await getTrialDays()).toBe(21);
  });

  it('accepts a numeric string stored as JSONB string', async () => {
    setAppConfig({ value: '7' });
    expect(await getTrialDays()).toBe(7);
  });

  it('falls back to the constant when the row is missing', async () => {
    expect(await getTrialDays()).toBe(14);
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });

  it('falls back and logs when the query errors', async () => {
    setAppConfig(null, { message: 'db down' });
    expect(await getTrialDays()).toBe(14);
    expect(mockLogger.error).toHaveBeenCalledWith('Error reading trial_days from app_config', { detail: 'db down' });
  });

  it.each([[0], [91], [2.5], ['abc'], [null], [true]])('falls back and warns on invalid value %s', async (value) => {
    setAppConfig({ value });
    expect(await getTrialDays()).toBe(14);
    expect(mockLogger.warn).toHaveBeenCalledWith('Invalid app_config.trial_days, using default', { fallback: 14 });
  });
});

describe('getEntitlements', () => {
  it('returns free/none when there is no founder row and no subscription', async () => {
    const result = await getEntitlements(USER_ID);
    expect(result).toEqual({ planCode: 'free', isFounder: false, status: 'none', trialEnd: null });
  });

  it('returns pro/active when the user is a founder, regardless of subscription', async () => {
    setFounder({ user_id: USER_ID });
    const result = await getEntitlements(USER_ID);
    expect(result).toEqual({ planCode: 'pro', isFounder: true, status: 'active', trialEnd: null });
  });

  it('returns free/none and logs when the subscription query errors', async () => {
    setSubscription(null, { message: 'boom' });
    const result = await getEntitlements(USER_ID);
    expect(result).toEqual({ planCode: 'free', isFounder: false, status: 'none', trialEnd: null });
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Error fetching subscription for entitlements',
      expect.objectContaining({ userId: USER_ID })
    );
  });

  it('returns the plan for an active paid subscription', async () => {
    setSubscription({ plan_code: 'plus', status: 'active', trial_end: null });
    const result = await getEntitlements(USER_ID);
    expect(result).toEqual({ planCode: 'plus', isFounder: false, status: 'active', trialEnd: null });
  });

  it('returns the plan for a past_due subscription (grace period)', async () => {
    setSubscription({ plan_code: 'pro', status: 'past_due', trial_end: null });
    const result = await getEntitlements(USER_ID);
    expect(result.planCode).toBe('pro');
    expect(result.status).toBe('past_due');
  });

  it('returns the plan for a subscription still trialing', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    setSubscription({ plan_code: 'pro', status: 'trialing', trial_end: future });
    const result = await getEntitlements(USER_ID);
    expect(result).toEqual({ planCode: 'pro', isFounder: false, status: 'trialing', trialEnd: future });
  });

  it('falls back to free/none once the trial has expired', async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    setSubscription({ plan_code: 'pro', status: 'trialing', trial_end: past });
    const result = await getEntitlements(USER_ID);
    expect(result).toEqual({ planCode: 'free', isFounder: false, status: 'none', trialEnd: past });
  });

  it('returns free for a canceled subscription', async () => {
    setSubscription({ plan_code: 'plus', status: 'canceled', trial_end: null });
    const result = await getEntitlements(USER_ID);
    expect(result.planCode).toBe('free');
    expect(result.status).toBe('canceled');
  });
});

describe('getEntitlements with referral rewards', () => {
  it('lifts a user without subscription to plus while a reward runs', async () => {
    mockHasActiveReferralReward.mockResolvedValue(true);
    expect((await getEntitlements(USER_ID)).planCode).toBe('plus');
  });

  it('lifts an expired trial to plus while a reward runs', async () => {
    mockHasActiveReferralReward.mockResolvedValue(true);
    setSubscription({ plan_code: 'pro', status: 'trialing', trial_end: '2020-01-01T00:00:00Z' });
    expect((await getEntitlements(USER_ID)).planCode).toBe('plus');
  });

  it('never downgrades a paid pro plan', async () => {
    mockHasActiveReferralReward.mockResolvedValue(true);
    setSubscription({ plan_code: 'pro', status: 'active', trial_end: null });
    expect((await getEntitlements(USER_ID)).planCode).toBe('pro');
    expect(mockHasActiveReferralReward).not.toHaveBeenCalled();
  });

  it('does not consult rewards when the subscription query fails', async () => {
    setSubscription(null, { message: 'db down' });
    expect((await getEntitlements(USER_ID)).planCode).toBe('free');
    expect(mockHasActiveReferralReward).not.toHaveBeenCalled();
  });
});

describe('getActivePlan', () => {
  it('returns just the plan code', async () => {
    setSubscription({ plan_code: 'plus', status: 'active', trial_end: null });
    expect(await getActivePlan(USER_ID)).toBe('plus');
  });
});

const BEFORE_CUTOFF = '2026-10-01T10:00:00Z';
const AFTER_CUTOFF = '2026-10-21T00:00:01Z';

function paidPlus(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    plan_code: 'plus',
    status: 'active',
    trial_end: null,
    stripe_subscription_id: 'sub_123',
    created_at: AFTER_CUTOFF,
    ...overrides,
  };
}

describe('getMaxActiveHabits', () => {
  it('caps free users at BASE_MAX_ACTIVE_HABITS (3)', async () => {
    expect(BASE_MAX_ACTIVE_HABITS).toBe(3);
    expect(await getMaxActiveHabits(USER_ID)).toBe(BASE_MAX_ACTIVE_HABITS);
  });

  it('caps new Plus subscribers at PLUS_MAX_ACTIVE_HABITS (10)', async () => {
    setSubscription(paidPlus());
    expect(PLUS_MAX_ACTIVE_HABITS).toBe(10);
    expect(await getMaxActiveHabits(USER_ID)).toBe(PLUS_MAX_ACTIVE_HABITS);
  });

  it('keeps Plus unlimited for subscriptions created before the cutoff', async () => {
    setSubscription(paidPlus({ created_at: BEFORE_CUTOFF }));
    expect(await getMaxActiveHabits(USER_ID)).toBe(Number.POSITIVE_INFINITY);
  });

  it('caps Plus from a referral reward (no Stripe row) at 10', async () => {
    mockHasActiveReferralReward.mockResolvedValue(true);
    expect(await getMaxActiveHabits(USER_ID)).toBe(PLUS_MAX_ACTIVE_HABITS);
  });

  it('is unlimited for Pro', async () => {
    setSubscription({ plan_code: 'pro', status: 'active', trial_end: null });
    expect(await getMaxActiveHabits(USER_ID)).toBe(Number.POSITIVE_INFINITY);
  });

  it('is unlimited for founders', async () => {
    setFounder({ user_id: USER_ID });
    expect(await getMaxActiveHabits(USER_ID)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('isPlusGrandfathered', () => {
  it('is true for a paid Plus subscription created before the cutoff', async () => {
    setSubscription(paidPlus({ created_at: BEFORE_CUTOFF }));
    expect(await isPlusGrandfathered(USER_ID)).toBe(true);
  });

  it('accepts past_due as still paid', async () => {
    setSubscription(paidPlus({ created_at: BEFORE_CUTOFF, status: 'past_due' }));
    expect(await isPlusGrandfathered(USER_ID)).toBe(true);
  });

  it('is false exactly at the cutoff', async () => {
    setSubscription(paidPlus({ created_at: PLUS_GRANDFATHER_CUTOFF }));
    expect(await isPlusGrandfathered(USER_ID)).toBe(false);
  });

  it.each([
    ['no row', null],
    ['no created_at', { ...paidPlus(), created_at: null }],
    ['pro plan', paidPlus({ created_at: BEFORE_CUTOFF, plan_code: 'pro' })],
    ['no Stripe subscription', paidPlus({ created_at: BEFORE_CUTOFF, stripe_subscription_id: null })],
    ['canceled', paidPlus({ created_at: BEFORE_CUTOFF, status: 'canceled' })],
    ['trialing', paidPlus({ created_at: BEFORE_CUTOFF, status: 'trialing' })],
  ])('is false for %s', async (_label, row) => {
    setSubscription(row);
    expect(await isPlusGrandfathered(USER_ID)).toBe(false);
  });

  it('is false and logs when the query errors', async () => {
    setSubscription(null, { message: 'db down' });
    expect(await isPlusGrandfathered(USER_ID)).toBe(false);
    expect(mockLogger.error).toHaveBeenCalledWith('Error checking Plus grandfathering', { userId: USER_ID, detail: 'db down' });
  });
});

describe('getMaxHabitLinks', () => {
  it('follows the 1 / 3 / 10 table', async () => {
    expect(HABIT_LINK_LIMITS).toEqual({ free: 1, plus: 3, pro: 10 });
    expect(await getMaxHabitLinks(USER_ID)).toBe(1);
    setSubscription(paidPlus());
    expect(await getMaxHabitLinks(USER_ID)).toBe(3);
    setSubscription({ plan_code: 'pro', status: 'active', trial_end: null });
    expect(await getMaxHabitLinks(USER_ID)).toBe(10);
  });
});

describe('getStatsWindowDays', () => {
  it('is 30 days on Base, 365 on Plus and unlimited on Pro', async () => {
    expect(STATS_WINDOW_DAYS).toEqual({ free: 30, plus: 365, pro: null });
    expect(await getStatsWindowDays(USER_ID)).toBe(30);
    setSubscription(paidPlus());
    expect(await getStatsWindowDays(USER_ID)).toBe(365);
    setSubscription({ plan_code: 'pro', status: 'active', trial_end: null });
    expect(await getStatsWindowDays(USER_ID)).toBeNull();
  });
});

describe('statsWindowStartDate', () => {
  const NOW = new Date('2026-10-20T12:00:00Z');

  it('counts today as the first day of the window', () => {
    expect(statsWindowStartDate(1, NOW)).toBe('2026-10-20');
    expect(statsWindowStartDate(30, NOW)).toBe('2026-09-21');
  });

  it('returns null for an unlimited window', () => {
    expect(statsWindowStartDate(null, NOW)).toBeNull();
  });

  it('defaults to the current date', () => {
    expect(statsWindowStartDate(1)).toBe(new Date().toISOString().slice(0, 10));
  });
});

describe('clampFromDate', () => {
  it('keeps the requested date without a window', () => {
    expect(clampFromDate('2020-01-01', null)).toBe('2020-01-01');
    expect(clampFromDate(undefined, null)).toBeUndefined();
  });

  it('uses the window start when nothing was requested', () => {
    expect(clampFromDate(undefined, '2026-09-21')).toBe('2026-09-21');
  });

  it('picks the later of both dates', () => {
    expect(clampFromDate('2020-01-01', '2026-09-21')).toBe('2026-09-21');
    expect(clampFromDate('2026-10-01', '2026-09-21')).toBe('2026-10-01');
  });
});

describe('getPlanSummary', () => {
  it('merges entitlements with the billing fields and hides Stripe ids', async () => {
    setSubscription({
      plan_code: 'plus',
      status: 'active',
      trial_end: null,
      stripe_customer_id: 'cus_1',
      current_period_end: '2026-11-20T00:00:00Z',
      cancel_at_period_end: true,
    });
    const summary = await getPlanSummary(USER_ID);
    expect(summary).toEqual({
      planCode: 'plus',
      isFounder: false,
      status: 'active',
      trialEnd: null,
      currentPeriodEnd: '2026-11-20T00:00:00Z',
      cancelAtPeriodEnd: true,
      hasStripeCustomer: true,
    });
    expect(JSON.stringify(summary)).not.toContain('cus_1');
  });

  it('defaults billing fields when there is no row', async () => {
    const summary = await getPlanSummary(USER_ID);
    expect(summary).toMatchObject({ planCode: 'free', currentPeriodEnd: null, cancelAtPeriodEnd: false, hasStripeCustomer: false });
  });

  it('logs and still returns the plan when the billing query errors', async () => {
    setSubscription(null, { message: 'boom' });
    const summary = await getPlanSummary(USER_ID);
    expect(summary.hasStripeCustomer).toBe(false);
    expect(mockLogger.error).toHaveBeenCalledWith('Error fetching subscription for plan summary', { userId: USER_ID, detail: 'boom' });
  });
});

describe('getMaxActiveManifestations', () => {
  it('caps free users at BASE_MAX_ACTIVE_MANIFESTATIONS', async () => {
    expect(await getMaxActiveManifestations(USER_ID)).toBe(BASE_MAX_ACTIVE_MANIFESTATIONS);
  });

  it('is unlimited for paid plans', async () => {
    setSubscription({ plan_code: 'plus', status: 'active', trial_end: null });
    expect(await getMaxActiveManifestations(USER_ID)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('requireMinPlan', () => {
  it('rejects a free user requiring plus', async () => {
    expect(await requireMinPlan(USER_ID, 'plus')).toBe(false);
  });

  it('accepts a plus user requiring plus', async () => {
    setSubscription({ plan_code: 'plus', status: 'active', trial_end: null });
    expect(await requireMinPlan(USER_ID, 'plus')).toBe(true);
  });

  it('accepts a pro user requiring plus', async () => {
    setSubscription({ plan_code: 'pro', status: 'active', trial_end: null });
    expect(await requireMinPlan(USER_ID, 'plus')).toBe(true);
  });

  it('rejects a plus user requiring pro', async () => {
    setSubscription({ plan_code: 'plus', status: 'active', trial_end: null });
    expect(await requireMinPlan(USER_ID, 'pro')).toBe(false);
  });

  it('accepts anyone requiring free', async () => {
    expect(await requireMinPlan(USER_ID, 'free')).toBe(true);
  });
});

describe('activateUserIfNeeded', () => {
  it('does nothing if a subscription row already exists', async () => {
    setSubscription({ user_id: USER_ID });
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('logs and returns early if checking the existing subscription errors', async () => {
    setSubscription(null, { message: 'db down' });
    await activateUserIfNeeded(USER_ID, 14);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Error checking existing subscription on activation',
      expect.objectContaining({ userId: USER_ID })
    );
  });

  it('grants a founder subscription when a slot is available', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: true, position: 3 }], error: null });
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('grant_founder_if_available', { p_user_id: USER_ID });
    expect(mockLogger.info).toHaveBeenCalledWith('Founder slot granted', { userId: USER_ID, position: 3 });
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'founder_granted', { position: 3 });
  });

  it('never grants a founder slot to someone who chose to pay anyway', async () => {
    tableResponses.product_events = { data: [{ id: 'e1' }], error: null };
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(true);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'trial_started', expect.any(Object));
    tableResponses.product_events = { data: [], error: null };
  });

  it('still offers the founder slot if the acknowledgement lookup fails', async () => {
    tableResponses.product_events = { data: null as unknown as unknown[], error: { message: 'down' } };
    mockRpc.mockResolvedValueOnce({ data: [{ granted: true, position: 4 }], error: null });
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(true);
    expect(mockRpc).toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith('Could not check founder offer acknowledgement', expect.any(Object));
    tableResponses.product_events = { data: [], error: null };
  });

  it('starts a trial when no founder slot is available', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: false, position: null }], error: null });
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith('Trial started on activation', expect.objectContaining({ userId: USER_ID }));
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'trial_started', expect.objectContaining({ trialEnd: expect.any(String) }));
  });

  it('uses app_config.trial_days when no explicit value is passed', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: false, position: null }], error: null });
    setAppConfig({ value: 30 });
    expect(await activateUserIfNeeded(USER_ID)).toBe(true);
    expect(insertedTrialDays()).toBe(30);
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'trial_started', expect.objectContaining({ trialDays: 30 }));
  });

  it('prefers an explicit trialDays over app_config', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: false, position: null }], error: null });
    setAppConfig({ value: 30 });
    await activateUserIfNeeded(USER_ID, 5);
    expect(insertedTrialDays()).toBe(5);
  });

  it('starts a trial when the founder RPC errors', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'rpc failed' } });
    await activateUserIfNeeded(USER_ID, 14);
    expect(mockLogger.error).toHaveBeenCalledWith('Error granting founder status', expect.objectContaining({ userId: USER_ID }));
    expect(mockLogger.info).toHaveBeenCalledWith('Trial started on activation', expect.objectContaining({ userId: USER_ID }));
  });

  it('logs when inserting the founder subscription row fails', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: true, position: 1 }], error: null });
    tableResponses.insert = { error: { message: 'insert failed' } };
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(false);
    expect(mockLogger.error).toHaveBeenCalledWith('Error inserting founder subscription row', expect.objectContaining({ userId: USER_ID }));
  });

  it('logs when inserting the trial subscription row fails', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: false, position: null }], error: null });
    tableResponses.insert = { error: { message: 'insert failed' } };
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(false);
    expect(mockLogger.error).toHaveBeenCalledWith('Error inserting trial subscription row', expect.objectContaining({ userId: USER_ID }));
  });
});
