import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.hoisted(() => vi.fn());
const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
const mockTrack = vi.hoisted(() => vi.fn());

vi.mock('@/lib/product-events', () => ({ track: mockTrack }));

const mockHasActiveReferralReward = vi.hoisted(() => vi.fn());
vi.mock('@/lib/referral-rewards', () => ({ hasActiveReferralReward: mockHasActiveReferralReward }));

const tableResponses = vi.hoisted(() => ({
  founders: { maybeSingle: { data: null as unknown, error: null as unknown } },
  subscriptions: { maybeSingle: { data: null as unknown, error: null as unknown } },
  insert: { error: null as unknown },
}));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: vi.fn((table: 'founders' | 'subscriptions') => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue(tableResponses[table].maybeSingle),
        })),
      })),
      insert: vi.fn().mockResolvedValue(tableResponses.insert),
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
  BASE_MAX_ACTIVE_HABITS,
  BASE_MAX_ACTIVE_MANIFESTATIONS,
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
  tableResponses.insert = { error: null };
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

describe('getMaxActiveHabits', () => {
  it('caps free users at BASE_MAX_ACTIVE_HABITS', async () => {
    expect(await getMaxActiveHabits(USER_ID)).toBe(BASE_MAX_ACTIVE_HABITS);
  });

  it('is unlimited for paid plans', async () => {
    setSubscription({ plan_code: 'pro', status: 'active', trial_end: null });
    expect(await getMaxActiveHabits(USER_ID)).toBe(Number.POSITIVE_INFINITY);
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

  it('starts a trial when no founder slot is available', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ granted: false, position: null }], error: null });
    expect(await activateUserIfNeeded(USER_ID, 14)).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith('Trial started on activation', expect.objectContaining({ userId: USER_ID }));
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'trial_started', expect.objectContaining({ trialEnd: expect.any(String) }));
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
