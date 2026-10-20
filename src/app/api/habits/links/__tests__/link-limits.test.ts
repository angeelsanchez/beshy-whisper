import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  or: vi.fn(),
  getMaxHabitLinks: vi.fn(),
  checkActiveHabitLimit: vi.fn(),
  track: vi.fn(),
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: vi.fn(() => ({ select: vi.fn(() => ({ or: mocks.or })) })) },
}));
vi.mock('@/lib/entitlements', () => ({
  getMaxHabitLinks: mocks.getMaxHabitLinks,
  HABIT_LINK_LIMITS: { free: 1, plus: 3, pro: 10 },
}));
vi.mock('@/app/api/habits/[habitId]/reactivation-limit', () => ({
  checkActiveHabitLimit: mocks.checkActiveHabitLimit,
}));
vi.mock('@/lib/product-events', () => ({ track: mocks.track }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));

import { NextResponse } from 'next/server';
import { countActiveHabitLinks, checkHabitLinkLimit, checkLinkAcceptLimits } from '../link-limits';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.or.mockResolvedValue({ count: 0, error: null });
  mocks.getMaxHabitLinks.mockResolvedValue(1);
  mocks.checkActiveHabitLimit.mockResolvedValue(null);
});

describe('countActiveHabitLinks', () => {
  it('counts sent pending/accepted and received accepted links', async () => {
    mocks.or.mockResolvedValue({ count: 2, error: null });
    expect(await countActiveHabitLinks(USER_ID)).toBe(2);
    expect(mocks.or).toHaveBeenCalledWith(
      `and(requester_id.eq.${USER_ID},status.in.(pending,accepted)),and(responder_id.eq.${USER_ID},status.eq.accepted)`
    );
  });

  it('treats a null count as zero', async () => {
    mocks.or.mockResolvedValue({ count: null, error: null });
    expect(await countActiveHabitLinks(USER_ID)).toBe(0);
  });

  it('rejects a non-UUID id without querying', async () => {
    expect(await countActiveHabitLinks('x),or(1.eq.1')).toBeNull();
    expect(mocks.or).not.toHaveBeenCalled();
  });

  it('returns null and logs on error', async () => {
    mocks.or.mockResolvedValue({ count: null, error: { message: 'boom' } });
    expect(await countActiveHabitLinks(USER_ID)).toBeNull();
    expect(mocks.logger.error).toHaveBeenCalledWith('Error counting active habit links', { detail: 'boom' });
  });
});

describe('checkHabitLinkLimit', () => {
  it('allows below the plan limit', async () => {
    expect(await checkHabitLinkLimit(USER_ID, 'request')).toBeNull();
  });

  it('returns 403 upgradeRequired for Base at 1 partner', async () => {
    mocks.or.mockResolvedValue({ count: 1, error: null });
    const res = await checkHabitLinkLimit(USER_ID, 'request');
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({
      error: 'Tu plan permite 1 partner de hábito. Mejora tu plan para tener más.',
      upgradeRequired: true,
    });
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'paywall_viewed', { feature: 'habit_partners_limit', source: 'request' });
  });

  it('pluralises for Plus', async () => {
    mocks.getMaxHabitLinks.mockResolvedValue(3);
    mocks.or.mockResolvedValue({ count: 3, error: null });
    const res = await checkHabitLinkLimit(USER_ID, 'accept');
    expect((await res?.json()).error).toContain('3 partners');
  });

  it('returns 429 without upgrade for Pro at the top limit', async () => {
    mocks.getMaxHabitLinks.mockResolvedValue(10);
    mocks.or.mockResolvedValue({ count: 10, error: null });
    const res = await checkHabitLinkLimit(USER_ID, 'request');
    expect(res?.status).toBe(429);
    expect((await res?.json()).upgradeRequired).toBeUndefined();
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('returns 500 when counting fails', async () => {
    mocks.or.mockResolvedValue({ count: null, error: { message: 'boom' } });
    expect((await checkHabitLinkLimit(USER_ID, 'request'))?.status).toBe(500);
  });
});

describe('checkLinkAcceptLimits', () => {
  it('stops at the partner limit before checking habits', async () => {
    mocks.or.mockResolvedValue({ count: 1, error: null });
    const res = await checkLinkAcceptLimits(USER_ID);
    expect(res?.status).toBe(403);
    expect(mocks.checkActiveHabitLimit).not.toHaveBeenCalled();
  });

  it('then applies the active habit limit', async () => {
    const habitLimit = NextResponse.json({ upgradeRequired: true }, { status: 403 });
    mocks.checkActiveHabitLimit.mockResolvedValue(habitLimit);
    expect(await checkLinkAcceptLimits(USER_ID)).toBe(habitLimit);
    expect(mocks.checkActiveHabitLimit).toHaveBeenCalledWith({ userId: USER_ID, source: 'link_accept' });
  });

  it('allows when both limits pass', async () => {
    expect(await checkLinkAcceptLimits(USER_ID)).toBeNull();
  });
});
