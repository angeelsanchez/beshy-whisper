import { describe, it, expect, vi, beforeEach } from 'vitest';

const { db, mockTrack, mockLogger } = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  mockTrack: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: (t: string) => db.current.from(t) } }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import { hasActiveReferralReward, grantReferralReward } from '../referral-rewards';
import { MAX_REFERRAL_REWARDS_PER_YEAR } from '@/utils/referral-helpers';

const NOW = new Date('2026-09-23T12:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
  db.current = createSupabaseChainMock();
});

describe('hasActiveReferralReward', () => {
  it('is true when a reward window covers now', async () => {
    db.current.queue('referral_rewards', { data: [{ id: 'r1' }] });
    expect(await hasActiveReferralReward('u', NOW)).toBe(true);
  });

  it('is false with no rows or on error', async () => {
    db.current.queue('referral_rewards', { data: [] });
    expect(await hasActiveReferralReward('u')).toBe(false);
    db.current.queue('referral_rewards', { data: null, error: { message: 'db' } });
    expect(await hasActiveReferralReward('u', NOW)).toBe(false);
  });
});

describe('grantReferralReward', () => {
  it('grants a month starting now when nothing is running', async () => {
    db.current.queue('referral_rewards', { count: 0 }, { data: null }, { error: null });
    expect(await grantReferralReward('u', 'ref-1', NOW)).toBe('granted');
    const insert = db.current.calls.find(c => c.method === 'insert');
    expect(insert?.args[0]).toEqual(expect.objectContaining({
      starts_at: NOW.toISOString(),
      ends_at: '2026-10-23T12:00:00.000Z',
    }));
    expect(mockTrack).toHaveBeenCalledWith('u', 'referral_reward_granted', expect.any(Object));
  });

  it('stacks after a running reward', async () => {
    db.current.queue('referral_rewards', { count: 1 }, { data: { ends_at: '2026-10-01T00:00:00Z' } }, { error: null });
    await grantReferralReward('u', 'ref-2', NOW);
    const insert = db.current.calls.find(c => c.method === 'insert');
    expect(insert?.args[0]).toEqual(expect.objectContaining({ starts_at: '2026-10-01T00:00:00.000Z' }));
  });

  it('caps at the yearly maximum', async () => {
    db.current.queue('referral_rewards', { count: MAX_REFERRAL_REWARDS_PER_YEAR });
    expect(await grantReferralReward('u', 'ref-3', NOW)).toBe('capped');
    expect(mockTrack).toHaveBeenCalledWith('u', 'referral_reward_capped', { referralId: 'ref-3' });
  });

  it('reports errors at each step', async () => {
    db.current.queue('referral_rewards', { count: null, error: { message: 'count' } });
    expect(await grantReferralReward('u', 'r', NOW)).toBe('error');

    db.current.queue('referral_rewards', { count: null }, { data: null, error: { message: 'latest' } });
    expect(await grantReferralReward('u', 'r', NOW)).toBe('error');

    db.current.queue('referral_rewards', { count: 0 }, { data: null }, { error: { message: 'insert' } });
    expect(await grantReferralReward('u', 'r', NOW)).toBe('error');
    expect(mockLogger.error).toHaveBeenCalledTimes(3);
  });
});
