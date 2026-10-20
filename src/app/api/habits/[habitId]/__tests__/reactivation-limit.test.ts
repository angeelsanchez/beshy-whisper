import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.neq = vi.fn();
  builder.then = vi.fn();
  return {
    builder,
    getMaxActiveHabits: vi.fn(),
    track: vi.fn(),
    logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
    countResult: { count: 0 as number | null, error: null as { message: string } | null },
  };
});

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn(() => mocks.builder) } }));
vi.mock('@/lib/entitlements', () => ({ getMaxActiveHabits: mocks.getMaxActiveHabits }));
vi.mock('@/lib/product-events', () => ({ track: mocks.track }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));

import { checkActiveHabitLimit, checkHabitReactivationLimit, MAX_HABITS_PER_USER } from '../reactivation-limit';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const HABIT_ID = '550e8400-e29b-41d4-a716-446655440099';

function setCount(count: number | null, error: { message: string } | null = null): void {
  mocks.countResult = { count, error };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.builder.select.mockImplementation(() => mocks.builder);
  mocks.builder.eq.mockImplementation(() => mocks.builder);
  // The builder is awaited directly when nothing is excluded.
  mocks.builder.then.mockImplementation((resolve: (v: unknown) => void) => resolve(mocks.countResult));
  mocks.builder.neq.mockImplementation(() => Promise.resolve(mocks.countResult));
  mocks.getMaxActiveHabits.mockResolvedValue(3);
  setCount(0);
});

describe('checkActiveHabitLimit', () => {
  it('keeps a technical cap of 50', () => {
    expect(MAX_HABITS_PER_USER).toBe(50);
  });

  it('allows creating below the plan limit', async () => {
    setCount(2);
    expect(await checkActiveHabitLimit({ userId: USER_ID, source: 'create' })).toBeNull();
    expect(mocks.builder.neq).not.toHaveBeenCalled();
    expect(mocks.builder.eq).toHaveBeenCalledWith('user_id', USER_ID);
  });

  it('returns 403 upgradeRequired and tracks the source at the plan limit', async () => {
    setCount(3);
    const res = await checkActiveHabitLimit({ userId: USER_ID, source: 'create' });
    expect(res?.status).toBe(403);
    const json = await res?.json();
    expect(json).toEqual({
      error: 'Tu plan permite hasta 3 hábitos activos. Mejora tu plan para crear más.',
      upgradeRequired: true,
    });
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'paywall_viewed', { feature: 'habits_limit', source: 'create' });
  });

  it('uses link copy when accepting a partner invitation', async () => {
    mocks.getMaxActiveHabits.mockResolvedValue(10);
    setCount(10);
    const res = await checkActiveHabitLimit({ userId: USER_ID, source: 'link_accept' });
    expect((await res?.json()).error).toContain('unirte a más hábitos');
  });

  it('returns 400 at the technical cap even when the plan is unlimited', async () => {
    mocks.getMaxActiveHabits.mockResolvedValue(Number.POSITIVE_INFINITY);
    setCount(MAX_HABITS_PER_USER);
    const res = await checkActiveHabitLimit({ userId: USER_ID, source: 'create' });
    expect(res?.status).toBe(400);
    expect(mocks.getMaxActiveHabits).not.toHaveBeenCalled();
  });

  it('treats a null count as zero', async () => {
    setCount(null);
    expect(await checkActiveHabitLimit({ userId: USER_ID, source: 'create' })).toBeNull();
  });

  it('returns 500 when counting fails', async () => {
    setCount(null, { message: 'boom' });
    const res = await checkActiveHabitLimit({ userId: USER_ID, source: 'create' });
    expect(res?.status).toBe(500);
    expect(mocks.logger.error).toHaveBeenCalledWith('Error counting active habits for limit', { detail: 'boom' });
  });
});

describe('checkHabitReactivationLimit', () => {
  it('excludes the habit being reactivated and tracks the reactivate source', async () => {
    setCount(3);
    const res = await checkHabitReactivationLimit(USER_ID, HABIT_ID);
    expect(mocks.builder.neq).toHaveBeenCalledWith('id', HABIT_ID);
    expect(res?.status).toBe(403);
    expect((await res?.json()).error).toContain('reactivar más');
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'paywall_viewed', { feature: 'habits_limit', source: 'reactivate' });
  });
});
