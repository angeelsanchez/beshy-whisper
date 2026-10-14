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
const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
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
const DAY_MS = 86_400_000;

function makeRequest(method: 'GET' | 'POST', auth?: string): NextRequest {
  const headers: Record<string, string> = auth ? { authorization: auth } : {};
  return new NextRequest('http://localhost/api/cron/renewal-reminders', { method, headers });
}

function queue(...data: unknown[]): void {
  for (const d of data) db.queue.push({ data: d, error: null });
}

function renewalRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'sub-9',
    user_id: USER_ID,
    plan_code: 'plus',
    interval: 'monthly',
    current_period_end: new Date(Date.now() + 15.5 * DAY_MS).toISOString(),
    renewal_notified_period_end: null,
    ...overrides,
  };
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

describe('/api/cron/renewal-reminders', () => {
  it('returns 401 without the bearer secret', async () => {
    expect((await GET(makeRequest('GET'))).status).toBe(401);
    expect((await POST(makeRequest('POST', 'Bearer wrong'))).status).toBe(401);
    expect(db.inserts).toHaveLength(0);
  });

  it('returns 500 when CRON_SECRET is not configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(makeRequest('GET', `Bearer ${SECRET}`))).status).toBe(500);
  });

  it('sends the legal renewal notice with date, amount and cancel sentence, bypassing preferences', async () => {
    const row = renewalRow();
    queue([row], [{ id: 'sub-9' }], null);
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect((await res.json()).results).toEqual({ sent: 1 });

    expect(db.updates[0]).toEqual({ renewal_notified_period_end: row.current_period_end });
    const notice = db.inserts[0];
    expect(notice.table).toBe('notifications');
    expect(notice.row.type).toBe('billing_renewal');
    expect(notice.row.title).toMatch(/^Tu suscripción a Plus se renueva el \d{1,2} de \p{L}+ de \d{4}$/u);
    expect(notice.row.body).toContain('5,99 € (IVA incluido) por un mes más de Plus');
    expect(notice.row.body).toContain('Puedes cancelar cuando quieras desde tu perfil → Suscripción.');
    expect(mockSendPushToUser).toHaveBeenCalledTimes(1);
    expect(mockSendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('is idempotent: a row already notified for this period is skipped', async () => {
    const row = renewalRow();
    queue([{ ...row, renewal_notified_period_end: row.current_period_end }]);
    const res = await POST(makeRequest('POST', `Bearer ${SECRET}`));
    expect((await res.json()).results).toEqual({ sent: 0 });
    expect(db.updates).toHaveLength(0);
    expect(db.inserts).toHaveLength(0);
  });

  it('is idempotent under concurrency: a lost claim sends nothing', async () => {
    queue([renewalRow()], []);
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    expect((await res.json()).results).toEqual({ sent: 0 });
    expect(db.inserts).toHaveLength(0);
  });

  it('returns 500 without leaking details when processing throws', async () => {
    db.rejectNext = true;
    const res = await GET(makeRequest('GET', `Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal server error' });
    expect(mockLogger.error).toHaveBeenCalledWith('Error in renewal-reminders cron', { detail: 'kaboom' });
  });
});
