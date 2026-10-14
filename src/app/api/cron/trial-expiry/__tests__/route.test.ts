import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const db = vi.hoisted(() => ({
  queue: [] as Array<{ data: unknown; error: unknown }>,
  inserts: [] as Array<{ table: string; row: Record<string, unknown> }>,
  updates: [] as Array<Record<string, unknown>>,
  rejectNext: false,
}));
const mockSendPushToUser = vi.hoisted(() => vi.fn());
const mockSendPushToUserIfEnabled = vi.hoisted(() => vi.fn());
const mockTrack = vi.hoisted(() => vi.fn());
const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/push-notify', () => ({
  sendPushToUser: mockSendPushToUser,
  sendPushToUserIfEnabled: mockSendPushToUserIfEnabled,
}));
vi.mock('@/lib/supabase-admin', () => {
  const CHAIN = ['select', 'eq', 'is', 'not', 'gt', 'lte', 'limit'];
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {};
    for (const m of CHAIN) b[m] = () => b;
    b.insert = (row: Record<string, unknown>) => { db.inserts.push({ table, row }); return b; };
    b.update = (row: Record<string, unknown>) => { db.updates.push(row); return b; };
    b.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
      if (db.rejectNext) {
        db.rejectNext = false;
        return Promise.reject(new Error('kaboom')).then(resolve, reject);
      }
      return Promise.resolve(db.queue.shift() ?? { data: null, error: null }).then(resolve, reject);
    };
    return b;
  }
  return { supabaseAdmin: { from: (table: string) => builder(table) } };
});

import { GET, POST } from '../route';

const SECRET = 'cron-secret-value';
const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const EXPIRED_ROW = { id: 'sub-1', user_id: USER_ID, trial_end: '2026-01-01T00:00:00.000Z' };

function makeRequest(method: 'GET' | 'POST', auth?: string): NextRequest {
  const headers: Record<string, string> = auth ? { authorization: auth } : {};
  return new NextRequest('http://localhost/api/cron/trial-expiry', { method, headers });
}

function queue(...data: unknown[]): void {
  for (const d of data) db.queue.push({ data: d, error: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  db.queue.length = 0;
  db.inserts.length = 0;
  db.updates.length = 0;
  db.rejectNext = false;
  vi.stubEnv('CRON_SECRET', SECRET);
  mockSendPushToUser.mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('/api/cron/trial-expiry', () => {
  it('returns 401 without the bearer secret', async () => {
    const res = await GET(makeRequest('GET'));
    expect(res.status).toBe(401);
    expect(db.updates).toHaveLength(0);
  });

  it('returns 401 with a wrong secret on POST', async () => {
    const res = await POST(makeRequest('POST', 'Bearer nope'));
    expect(res.status).toBe(401);
  });

  it('returns 500 when CRON_SECRET is not configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    expect(mockLogger.error).toHaveBeenCalledWith('CRON_SECRET not configured');
  });

  it('expires the trial, tracks it and sends the notice even if preferences disabled it', async () => {
    queue([EXPIRED_ROW], [{ id: 'sub-1' }], null, []);
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.results).toEqual({ expired: 1, endingNotified: 0 });

    expect(db.updates[0]).toMatchObject({ status: 'canceled', plan_code: 'free' });
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'trial_expired', { trialEnd: EXPIRED_ROW.trial_end });
    expect(db.inserts[0]).toMatchObject({ table: 'notifications', row: { type: 'billing_trial' } });
    expect(mockSendPushToUser).toHaveBeenCalledTimes(1);
    expect(mockSendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('is idempotent: a second run whose conditional update matches nothing sends nothing', async () => {
    queue([EXPIRED_ROW], [], []);
    const res = await POST(makeRequest('POST', `Bearer ${SECRET}`));
    const json = await res.json();
    expect(json.results).toEqual({ expired: 0, endingNotified: 0 });
    expect(mockTrack).not.toHaveBeenCalled();
    expect(db.inserts).toHaveLength(0);
    expect(mockSendPushToUser).not.toHaveBeenCalled();
  });

  it('sends the trial ending notice', async () => {
    const endingRow = { id: 'sub-2', user_id: USER_ID, trial_end: new Date(Date.now() + 2 * 86_400_000).toISOString() };
    queue([], [endingRow], [{ id: 'sub-2' }], null);
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    const json = await res.json();
    expect(json.results).toEqual({ expired: 0, endingNotified: 1 });
    expect(db.inserts[0].row.title).toBe('Tu prueba de Pro termina en 2 días');
  });

  it('returns 500 without leaking details when processing throws', async () => {
    db.rejectNext = true;
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal server error' });
    expect(mockLogger.error).toHaveBeenCalledWith('Error in trial-expiry cron', { detail: 'kaboom' });
  });
});
