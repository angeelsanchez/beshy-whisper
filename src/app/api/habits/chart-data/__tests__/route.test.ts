import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => {
  function createBuilder(): Record<string, ReturnType<typeof vi.fn>> {
    const b: Record<string, ReturnType<typeof vi.fn>> = {};
    for (const m of ['select', 'eq', 'gte', 'lte']) b[m] = vi.fn(() => b);
    b.order = vi.fn();
    return b;
  }
  return {
    getServerSession: vi.fn(),
    getStatsWindowDays: vi.fn(),
    habits: createBuilder(),
    logs: createBuilder(),
  };
});

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: (table: string) => (table === 'habit_logs' ? mocks.logs : mocks.habits) },
}));
vi.mock('@/lib/entitlements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/entitlements')>()),
  getStatsWindowDays: mocks.getStatsWindowDays,
}));

import { GET } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const HABIT_ID = '550e8400-e29b-41d4-a716-446655440099';
const DAY_MS = 24 * 60 * 60 * 1000;

function makeRequest(query: string): NextRequest {
  return new NextRequest(`http://localhost/api/habits/chart-data${query}`);
}

function isoDay(offsetDays: number): string {
  return new Date(Date.now() - offsetDays * DAY_MS).toISOString().slice(0, 10);
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const b of [mocks.habits, mocks.logs]) {
    for (const m of ['select', 'eq', 'gte', 'lte']) b[m].mockImplementation(() => b);
  }
  mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID } });
  mocks.getStatsWindowDays.mockResolvedValue(null);
  mocks.habits.order.mockResolvedValue({ data: [{ id: HABIT_ID, name: 'Leer' }], error: null });
  mocks.logs.order.mockResolvedValue({ data: [], error: null });
});

describe('GET /api/habits/chart-data', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET(makeRequest(''))).status).toBe(401);
  });

  it('returns 400 for an invalid view', async () => {
    expect((await GET(makeRequest('?view=decade'))).status).toBe(400);
  });

  it('returns 400 for invalid habit ids', async () => {
    expect((await GET(makeRequest('?habitIds=nope'))).status).toBe(400);
  });

  it('serves the full year on Pro', async () => {
    const res = await GET(makeRequest('?view=year'));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.windowDays).toBeNull();
    expect(json.windowLimited).toBe(false);
    expect(json.global).toHaveLength(12);
  });

  it('clamps the year view to 30 days on Base', async () => {
    mocks.getStatsWindowDays.mockResolvedValue(30);
    const res = await GET(makeRequest('?view=year'));
    const json = await res.json();
    expect(mocks.logs.gte).toHaveBeenCalledWith('completed_at', isoDay(29));
    expect(json.windowDays).toBe(30);
    expect(json.windowLimited).toBe(true);
  });

  it('does not limit the week view on Base', async () => {
    mocks.getStatsWindowDays.mockResolvedValue(30);
    const json = await (await GET(makeRequest('?view=week'))).json();
    expect(mocks.logs.gte).toHaveBeenCalledWith('completed_at', isoDay(6));
    expect(json.windowLimited).toBe(false);
    expect(json.global).toHaveLength(7);
  });

  it('computes per-habit data for the month view', async () => {
    mocks.logs.order.mockResolvedValue({ data: [{ habit_id: HABIT_ID, completed_at: isoDay(0), value: null }], error: null });
    const json = await (await GET(makeRequest(`?view=month&habitIds=${HABIT_ID}`))).json();
    expect(json.global).toHaveLength(4);
    expect(json.habits[0]).toMatchObject({ habitId: HABIT_ID, habitName: 'Leer' });
  });

  it('returns 500 when habits fail to load', async () => {
    mocks.habits.order.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect((await GET(makeRequest(''))).status).toBe(500);
  });

  it('returns 500 when logs fail to load', async () => {
    mocks.logs.order.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect((await GET(makeRequest(''))).status).toBe(500);
  });
});
