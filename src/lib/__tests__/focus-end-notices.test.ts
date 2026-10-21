import { describe, it, expect, vi, beforeEach } from 'vitest';

interface DbResponse {
  data: unknown;
  error: { message?: string; code?: string } | null;
}

const db = vi.hoisted(() => ({
  select: null as DbResponse | null,
  claim: (_id: string): DbResponse => ({ data: [{ id: _id }], error: null }),
  calls: [] as { kind: 'select' | 'update'; method: string; args: unknown[] }[],
}));
const mocks = vi.hoisted(() => ({
  sendPushToUserIfEnabled: vi.fn(),
  getBatchUserPreferences: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => {
  function builder(): Record<string, unknown> {
    let kind: 'select' | 'update' = 'select';
    let id = '';
    const b: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'not', 'is', 'gte', 'order', 'limit', 'update']) {
      b[method] = (...args: unknown[]) => {
        if (method === 'update') kind = 'update';
        if (method === 'eq' && args[0] === 'id') id = String(args[1]);
        db.calls.push({ kind, method, args });
        return b;
      };
    }
    b.then = (resolve: (v: DbResponse) => unknown, reject: (e: unknown) => unknown) => {
      const response = kind === 'update' ? db.claim(id) : db.select ?? { data: [], error: null };
      return Promise.resolve(response).then(resolve, reject);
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

import { FOCUS_END_BATCH_LIMIT, sendFocusEndNotices } from '@/lib/focus-end-notices';

const MIN = 60_000;
const NOW = new Date('2026-10-21T10:30:00.000Z');
const MISSING = { data: null, error: { code: '42703', message: 'column focus_sessions.end_notified_at does not exist' } };

function session(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    user_id: `user-${id}`,
    kind: 'lectura',
    planned_minutes: 25,
    started_at: new Date(NOW.getTime() - 27 * MIN).toISOString(),
    paused_ms: 0,
    status: 'running',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.calls = [];
  db.select = null;
  db.claim = (id: string) => ({ data: [{ id }], error: null });
  mocks.sendPushToUserIfEnabled.mockResolvedValue(true);
  mocks.getBatchUserPreferences.mockResolvedValue(new Map());
});

describe('sendFocusEndNotices', () => {
  it('queries only running timed sessions not notified yet, bounded and recent', async () => {
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 0, sent: 0 });
    const methods = db.calls.map((c) => [c.method, ...c.args]);
    expect(methods).toContainEqual(['eq', 'status', 'running']);
    expect(methods).toContainEqual(['not', 'planned_minutes', 'is', null]);
    expect(methods).toContainEqual(['is', 'end_notified_at', null]);
    expect(methods).toContainEqual(['limit', FOCUS_END_BATCH_LIMIT]);
    expect(mocks.getBatchUserPreferences).not.toHaveBeenCalled();
  });

  it('notifies only sessions whose planned end passed in the last 10 minutes', async () => {
    db.select = {
      data: [
        session('due'),
        session('early', { started_at: new Date(NOW.getTime() - 20 * MIN).toISOString() }),
        session('late', { started_at: new Date(NOW.getTime() - 40 * MIN).toISOString() }),
        session('paused-before', { paused_ms: 5 * MIN }),
        session('weird-status', { status: 'paused' }),
      ],
      error: null,
    };
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 1, sent: 1 });
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledTimes(1);
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledWith(
      'user-due',
      {
        title: 'Sesión completada',
        body: 'Tu biblioteca ya está lista: 25 min. Toca para cerrarla y dejar tu placa.',
        tag: 'focus-end-due',
        data: { url: '/focus', type: 'focus_end' },
      },
      'focus_end'
    );
  });

  it('claims with a conditional update so a session is notified once', async () => {
    db.select = { data: [session('a'), session('b')], error: null };
    db.claim = (id: string) => ({ data: id === 'a' ? [] : [{ id }], error: null });
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 2, sent: 1 });
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledTimes(1);
    expect(mocks.sendPushToUserIfEnabled.mock.calls[0][0]).toBe('user-b');
    const updates = db.calls.filter((c) => c.kind === 'update').map((c) => [c.method, ...c.args]);
    expect(updates).toContainEqual(['update', { end_notified_at: NOW.toISOString() }]);
    expect(updates).toContainEqual(['eq', 'status', 'running']);
    expect(updates).toContainEqual(['is', 'end_notified_at', null]);
  });

  it('skips users who turned the focus_end notification off, without claiming', async () => {
    db.select = { data: [session('muted'), session('on')], error: null };
    mocks.getBatchUserPreferences.mockResolvedValue(new Map([['user-muted', { focus_end: false }]]));
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 2, sent: 1 });
    expect(mocks.getBatchUserPreferences).toHaveBeenCalledWith(['user-muted', 'user-on']);
    expect(db.calls.some((c) => c.method === 'eq' && c.args[1] === 'muted')).toBe(false);
  });

  it('does not count undelivered pushes and does not retry them', async () => {
    db.select = { data: [session('a')], error: null };
    mocks.sendPushToUserIfEnabled.mockResolvedValue(false);
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 1, sent: 0 });
  });

  it('logs and continues when one claim fails', async () => {
    db.select = { data: [session('a'), session('b')], error: null };
    db.claim = (id: string) => (id === 'a' ? { data: null, error: { message: 'boom' } } : { data: [{ id }], error: null });
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 2, sent: 1 });
    expect(mocks.logger.error).toHaveBeenCalledWith('Error sending focus end notice', expect.objectContaining({ sessionId: 'a' }));
    mocks.sendPushToUserIfEnabled.mockRejectedValueOnce('raw');
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 2, sent: 0 });
    expect(mocks.logger.error).toHaveBeenLastCalledWith('Error sending focus end notice', { sessionId: 'b', detail: 'raw' });
  });

  it('throws on other query errors', async () => {
    db.select = { data: null, error: { message: 'down' } };
    await expect(sendFocusEndNotices(NOW)).rejects.toThrow('down');
    db.select = { data: null, error: { code: 'XX000' } };
    await expect(sendFocusEndNotices(NOW)).rejects.toThrow('list focus end candidates');
  });

  it('treats a missing data array as no candidates', async () => {
    db.select = { data: null, error: null };
    expect(await sendFocusEndNotices(NOW)).toEqual({ candidates: 0, sent: 0 });
  });
});

describe('sendFocusEndNotices before the migration', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('skips and warns once when the column is missing on the query', async () => {
    const { sendFocusEndNotices: fresh } = await import('@/lib/focus-end-notices');
    db.select = MISSING;
    expect(await fresh(NOW)).toEqual({ candidates: 0, sent: 0, skipped: 'column_missing' });
    db.select = { data: null, error: { code: 'PGRST204', message: 'x' } };
    expect(await fresh(NOW)).toEqual({ candidates: 0, sent: 0, skipped: 'column_missing' });
    expect(mocks.logger.warn).toHaveBeenCalledTimes(1);
    expect(mocks.sendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('stops when the column disappears between query and claim', async () => {
    const { sendFocusEndNotices: fresh } = await import('@/lib/focus-end-notices');
    db.select = { data: [session('a'), session('b')], error: null };
    db.claim = () => ({ data: null, error: { message: 'Could not find the end_notified_at column' } });
    expect(await fresh(NOW)).toEqual({ candidates: 2, sent: 0, skipped: 'column_missing' });
    expect(mocks.sendPushToUserIfEnabled).not.toHaveBeenCalled();
    expect(mocks.logger.warn).toHaveBeenCalledTimes(1);
  });
});
