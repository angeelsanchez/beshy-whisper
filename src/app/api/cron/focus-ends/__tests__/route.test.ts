import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { NextRequest } from 'next/server';

interface DbResponse {
  data: unknown;
  error: { message: string; code?: string } | null;
}

const db = vi.hoisted(() => ({
  select: { data: [], error: null } as DbResponse,
  claimed: new Set<string>(),
}));
const mocks = vi.hoisted(() => ({
  sendPushToUserIfEnabled: vi.fn(),
  getBatchUserPreferences: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

/** Claim real: la segunda petición sobre la misma sesión no la gana (end_notified_at ya no es NULL). */
vi.mock('@/lib/supabase-admin', () => {
  function builder(): Record<string, unknown> {
    let updating = false;
    let id = '';
    const b: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'not', 'is', 'gte', 'order', 'limit', 'update']) {
      b[method] = (...args: unknown[]) => {
        if (method === 'update') updating = true;
        if (method === 'eq' && args[0] === 'id') id = String(args[1]);
        return b;
      };
    }
    b.then = (resolve: (v: DbResponse) => unknown) => {
      if (!updating) return Promise.resolve(db.select).then(resolve);
      const won = !db.claimed.has(id);
      db.claimed.add(id);
      return Promise.resolve({ data: won ? [{ id }] : [], error: null }).then(resolve);
    };
    return b;
  }
  return { supabaseAdmin: { from: () => builder() } };
});
vi.mock('@/lib/push-notify', () => ({ sendPushToUserIfEnabled: mocks.sendPushToUserIfEnabled }));
vi.mock('@/lib/notification-preferences', async () => {
  const actual = await vi.importActual<typeof import('@/lib/notification-preferences')>('@/lib/notification-preferences');
  return { isNotificationEnabled: actual.isNotificationEnabled, getBatchUserPreferences: mocks.getBatchUserPreferences };
});
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));

import { GET, POST } from '../route';

const SECRET = 'cron-secret-for-focus-tests';
const original = process.env.CRON_SECRET;
const MIN = 60_000;

function request(method: 'GET' | 'POST', auth?: string): NextRequest {
  return new NextRequest('http://localhost/api/cron/focus-ends', {
    method,
    headers: auth ? { authorization: auth } : {},
  });
}

function session(id: string, minutesAgo: number, overrides: Record<string, unknown> = {}) {
  return {
    id, user_id: `user-${id}`, kind: 'trabajo', planned_minutes: 25,
    started_at: new Date(Date.now() - minutesAgo * MIN).toISOString(), paused_ms: 0, status: 'running', ...overrides,
  };
}

async function results(res: Response): Promise<unknown> {
  return (await res.json()).results;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  db.select = { data: [], error: null };
  db.claimed = new Set();
  mocks.sendPushToUserIfEnabled.mockResolvedValue(true);
  mocks.getBatchUserPreferences.mockResolvedValue(new Map());
});

afterAll(() => {
  process.env.CRON_SECRET = original;
});

describe('/api/cron/focus-ends', () => {
  it('returns 500 when CRON_SECRET is missing', async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(request('GET', `Bearer ${SECRET}`))).status).toBe(500);
    expect(mocks.sendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('returns 401 without or with a wrong bearer', async () => {
    db.select = { data: [session('a', 27)], error: null };
    expect((await GET(request('GET'))).status).toBe(401);
    expect((await POST(request('POST', 'Bearer nope'))).status).toBe(401);
    expect(mocks.sendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('tolerates the migration not being applied yet', async () => {
    db.select = { data: null, error: { code: '42703', message: 'column focus_sessions.end_notified_at does not exist' } };
    const res = await POST(request('POST', `Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(await results(res)).toEqual({ candidates: 0, sent: 0, skipped: 'column_missing' });
    expect(mocks.logger.warn).toHaveBeenCalledTimes(1);
  });

  it('notifies only running timed sessions whose end just passed, once each', async () => {
    db.select = {
      data: [
        session('due', 27),
        session('running-early', 10),
        session('stale', 60),
        session('free', 27, { planned_minutes: null }),
        session('paused', 27, { status: 'paused' }),
      ],
      error: null,
    };
    const first = await POST(request('POST', `Bearer ${SECRET}`));
    expect(await results(first)).toEqual({ candidates: 1, sent: 1 });
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledWith(
      'user-due',
      expect.objectContaining({ title: 'Sesión completada', body: 'Tu taller ya está listo: 25 min. Toca para cerrarla y dejar tu placa.' }),
      'focus_end'
    );

    const second = await GET(request('GET', `Bearer ${SECRET}`));
    expect(await results(second)).toEqual({ candidates: 1, sent: 0 });
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledTimes(1);
  });

  it('respects the focus_end preference', async () => {
    db.select = { data: [session('muted', 27)], error: null };
    mocks.getBatchUserPreferences.mockResolvedValue(new Map([['user-muted', { focus_end: false }]]));
    expect(await results(await POST(request('POST', `Bearer ${SECRET}`)))).toEqual({ candidates: 1, sent: 0 });
    expect(mocks.sendPushToUserIfEnabled).not.toHaveBeenCalled();
    expect(db.claimed.size).toBe(0);
  });

  it('returns 500 when the query fails', async () => {
    db.select = { data: null, error: { message: 'down' } };
    expect((await GET(request('GET', `Bearer ${SECRET}`))).status).toBe(500);
    db.select = { data: null, error: { code: 'XX', message: 'x' } };
    expect((await POST(request('POST', `Bearer ${SECRET}`))).status).toBe(500);
    expect(mocks.logger.error).toHaveBeenCalledWith('Error in focus-ends cron', expect.objectContaining({ detail: expect.stringContaining('down') }));
  });
});
