import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  countActiveHabits: vi.fn(),
  getMaxActiveHabits: vi.fn(),
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/entitlements', () => ({ getMaxActiveHabits: mocks.getMaxActiveHabits }));
vi.mock('@/app/api/habits/[habitId]/reactivation-limit', () => ({ countActiveHabits: mocks.countActiveHabits }));

import { GET } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID } });
  mocks.countActiveHabits.mockResolvedValue(3);
  mocks.getMaxActiveHabits.mockResolvedValue(3);
});

describe('GET /api/habits/limit', () => {
  it('returns 401 without session and never counts', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(mocks.countActiveHabits).not.toHaveBeenCalled();
  });

  it('returns the quota of the session user only', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ active: 3, max: 3 });
    expect(mocks.countActiveHabits).toHaveBeenCalledWith(USER_ID);
    expect(mocks.getMaxActiveHabits).toHaveBeenCalledWith(USER_ID);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('serialises an unlimited plan as max null', async () => {
    mocks.countActiveHabits.mockResolvedValue(14);
    mocks.getMaxActiveHabits.mockResolvedValue(Number.POSITIVE_INFINITY);
    expect(await (await GET()).json()).toEqual({ active: 14, max: null });
  });

  it('returns 500 when the count fails', async () => {
    mocks.countActiveHabits.mockResolvedValue(null);
    expect((await GET()).status).toBe(500);
  });

  it('returns 500 without internals when the plan lookup throws', async () => {
    mocks.getMaxActiveHabits.mockRejectedValue(new Error('db down'));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Error interno' });
    mocks.getMaxActiveHabits.mockRejectedValue('db');
    expect((await GET()).status).toBe(500);
  });
});
