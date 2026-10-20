import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => {
  const results: Record<string, unknown[]> = {};
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'insert']) b[m] = () => b;
    const next = (): Promise<unknown> => Promise.resolve((results[table] ?? []).shift() ?? { data: null, error: null });
    b.maybeSingle = next;
    b.single = next;
    return b;
  }
  return {
    results,
    builder,
    getServerSession: vi.fn(),
    checkHabitLinkLimit: vi.fn(),
    sendPush: vi.fn(),
  };
});

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: (t: string) => mocks.builder(t) } }));
vi.mock('@/lib/push-notify', () => ({ sendPushToUserIfEnabled: mocks.sendPush }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/app/api/habits/links/link-limits', () => ({ checkHabitLinkLimit: mocks.checkHabitLinkLimit }));

import { POST } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '550e8400-e29b-41d4-a716-446655440001';
const HABIT_ID = '550e8400-e29b-41d4-a716-446655440099';

function makeRequest(): NextRequest {
  return new NextRequest('http://localhost/api/habits/links/request', {
    method: 'POST',
    body: JSON.stringify({ responderId: OTHER_ID, requesterHabitId: HABIT_ID }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(mocks.results)) delete mocks.results[key];
  mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID, name: 'Ana' } });
  mocks.checkHabitLinkLimit.mockResolvedValue(null);
  mocks.sendPush.mockResolvedValue(undefined);
  mocks.results.habits = [{ data: { id: HABIT_ID, user_id: USER_ID, name: 'Leer' }, error: null }];
  mocks.results.users = [{ data: { id: OTHER_ID }, error: null }];
});

describe('POST /api/habits/links/request partner limit', () => {
  it('returns the plan-limit response and does not insert', async () => {
    mocks.checkHabitLinkLimit.mockResolvedValue(
      NextResponse.json({ error: 'Tu plan permite 1 partner', upgradeRequired: true }, { status: 403 })
    );
    const res = await POST(makeRequest());
    expect(res.status).toBe(403);
    expect((await res.json()).upgradeRequired).toBe(true);
    expect(mocks.checkHabitLinkLimit).toHaveBeenCalledWith(USER_ID, 'request');
    expect(mocks.sendPush).not.toHaveBeenCalled();
  });

  it('creates the link when below the limit', async () => {
    mocks.results.habit_links = [
      { data: null, error: null },
      { data: { id: 'link-1' }, error: null },
    ];
    const res = await POST(makeRequest());
    expect(res.status).toBe(201);
    expect(mocks.sendPush).toHaveBeenCalled();
  });
});
