import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => {
  const results: Record<string, unknown[]> = {};
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'insert', 'update']) b[m] = () => b;
    const next = (): Promise<unknown> => Promise.resolve((results[table] ?? []).shift() ?? { data: null, error: null });
    b.maybeSingle = next;
    b.single = next;
    return b;
  }
  return {
    results,
    builder,
    getServerSession: vi.fn(),
    checkLinkAcceptLimits: vi.fn(),
    sendPush: vi.fn(),
  };
});

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: (t: string) => mocks.builder(t) } }));
vi.mock('@/lib/push-notify', () => ({ sendPushToUserIfEnabled: mocks.sendPush }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/app/api/habits/links/link-limits', () => ({ checkLinkAcceptLimits: mocks.checkLinkAcceptLimits }));

import { POST } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '550e8400-e29b-41d4-a716-446655440001';
const LINK_ID = '550e8400-e29b-41d4-a716-446655440077';
const HABIT_ID = '550e8400-e29b-41d4-a716-446655440099';

function makeRequest(action: 'accept' | 'decline'): NextRequest {
  return new NextRequest('http://localhost/api/habits/links/respond', {
    method: 'POST',
    body: JSON.stringify({ linkId: LINK_ID, action }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(mocks.results)) delete mocks.results[key];
  mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID, name: 'Ana' } });
  mocks.checkLinkAcceptLimits.mockResolvedValue(null);
  mocks.sendPush.mockResolvedValue(undefined);
  mocks.results.habit_links = [
    {
      data: { id: LINK_ID, requester_id: OTHER_ID, responder_id: USER_ID, status: 'pending', requester_habit_id: HABIT_ID },
      error: null,
    },
  ];
});

describe('POST /api/habits/links/respond plan limits', () => {
  it('blocks accepting when a plan limit is reached', async () => {
    mocks.checkLinkAcceptLimits.mockResolvedValue(
      NextResponse.json({ error: 'Tu plan permite 1 partner', upgradeRequired: true }, { status: 403 })
    );
    const res = await POST(makeRequest('accept'));
    expect(res.status).toBe(403);
    expect(mocks.checkLinkAcceptLimits).toHaveBeenCalledWith(USER_ID);
    expect(mocks.sendPush).not.toHaveBeenCalled();
  });

  it('does not apply limits when declining', async () => {
    const res = await POST(makeRequest('decline'));
    expect(res.status).toBe(200);
    expect(mocks.checkLinkAcceptLimits).not.toHaveBeenCalled();
  });
});
