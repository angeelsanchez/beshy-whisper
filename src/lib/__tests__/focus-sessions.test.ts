import { describe, it, expect, vi, beforeEach } from 'vitest';

interface DbResponse {
  data: unknown;
  error: { message: string; code?: string } | null;
}

const { queue, calls } = vi.hoisted(() => ({
  queue: [] as DbResponse[],
  calls: [] as { table: string; method: string; args: unknown[] }[],
}));

vi.mock('@/lib/supabase-admin', () => {
  function next(): Promise<DbResponse> {
    return Promise.resolve(queue.shift() ?? { data: null, error: null });
  }
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'neq', 'in', 'gte', 'lt', 'order', 'limit', 'update', 'insert']) {
      b[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return b;
      };
    }
    b.maybeSingle = () => next();
    b.single = () => next();
    b.then = (resolve: (v: DbResponse) => unknown, reject: (e: unknown) => unknown) => next().then(resolve, reject);
    return b;
  }
  return { supabaseAdmin: { from: (table: string) => builder(table) } };
});

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import {
  FOCUS_DAILY_CAP_MINUTES,
  FOCUS_FREE_SESSION_MAX_MINUTES,
  FOCUS_HISTORY_DAYS,
  activeElapsedMs,
  buildDailyTotals,
  computeValidMinutes,
  focusFailureResponse,
  getFocusHistory,
  getOpenSession,
  localDateKey,
  localDayBounds,
  sessionMinuteLimit,
  startFocusSession,
  startFocusSessionSchema,
  toFocusSessionView,
  updateFocusSession,
  updateFocusSessionSchema,
  type FocusSessionRow,
} from '@/lib/focus-sessions';

const USER = '550e8400-e29b-41d4-a716-446655440000';
const OTHER = '660e8400-e29b-41d4-a716-446655440000';
const SESSION_ID = '770e8400-e29b-41d4-a716-446655440000';
const HABIT_ID = '880e8400-e29b-41d4-a716-446655440000';
const NOW = new Date(2026, 9, 20, 12, 0, 0);
const MIN = 60_000;

function row(overrides: Partial<FocusSessionRow> = {}): FocusSessionRow {
  return {
    id: SESSION_ID,
    user_id: USER,
    kind: 'lectura',
    planned_minutes: 25,
    started_at: new Date(NOW.getTime() - 30 * MIN).toISOString(),
    paused_ms: 0,
    paused_at: null,
    status: 'running',
    ended_at: null,
    valid_minutes: 0,
    note: null,
    habit_id: null,
    ...overrides,
  };
}

const ok = (data: unknown): DbResponse => ({ data, error: null });
const fail = (code?: string): DbResponse => ({ data: null, error: { message: 'boom', code } });

function updatePayload(): Record<string, unknown> {
  const call = calls.find((c) => c.method === 'update');
  return (call?.args[0] ?? {}) as Record<string, unknown>;
}

beforeEach(() => {
  queue.length = 0;
  calls.length = 0;
});

describe('schemas', () => {
  it('accepts a preset and a free session', () => {
    expect(startFocusSessionSchema.safeParse({ kind: 'estudio', plannedMinutes: 50 }).success).toBe(true);
    expect(startFocusSessionSchema.safeParse({ kind: 'otro', plannedMinutes: null, habitId: HABIT_ID }).success).toBe(true);
  });

  it('rejects client-sent minutes and bad kinds', () => {
    expect(startFocusSessionSchema.safeParse({ kind: 'lectura', plannedMinutes: 25, validMinutes: 99 }).success).toBe(false);
    expect(startFocusSessionSchema.safeParse({ kind: 'juego', plannedMinutes: 25 }).success).toBe(false);
    expect(startFocusSessionSchema.safeParse({ kind: 'lectura', plannedMinutes: 241 }).success).toBe(false);
  });

  it('validates update actions and note length', () => {
    expect(updateFocusSessionSchema.safeParse({ action: 'pause' }).success).toBe(true);
    expect(updateFocusSessionSchema.safeParse({ action: 'note', note: 'x'.repeat(281) }).success).toBe(false);
    expect(updateFocusSessionSchema.safeParse({ action: 'finish', minutes: 10 }).success).toBe(false);
  });
});

describe('pure helpers', () => {
  it('maps failures to HTTP responses', () => {
    expect(focusFailureResponse('not_found').status).toBe(404);
    expect(focusFailureResponse('forbidden').status).toBe(403);
    expect(focusFailureResponse('conflict').status).toBe(409);
    expect(focusFailureResponse('invalid_habit').status).toBe(400);
    expect(focusFailureResponse('db_error').status).toBe(500);
  });

  it('maps a row to the camelCase view', () => {
    expect(toFocusSessionView(row({ paused_ms: '1000' as unknown as number }))).toMatchObject({
      id: SESSION_ID, plannedMinutes: 25, pausedMs: 1000, status: 'running', habitId: null,
    });
  });

  it('subtracts pauses, including the one in progress, and uses ended_at when closed', () => {
    expect(activeElapsedMs(row({ paused_ms: 5 * MIN }), NOW)).toBe(25 * MIN);
    const paused = row({ status: 'paused', paused_ms: 0, paused_at: new Date(NOW.getTime() - 10 * MIN).toISOString() });
    expect(activeElapsedMs(paused, NOW)).toBe(20 * MIN);
    expect(activeElapsedMs(row({ status: 'paused', paused_at: null }), NOW)).toBe(30 * MIN);
    const closed = row({ status: 'finished', ended_at: new Date(NOW.getTime() - 20 * MIN).toISOString() });
    expect(activeElapsedMs(closed, NOW)).toBe(10 * MIN);
    expect(activeElapsedMs(row({ paused_ms: 60 * MIN }), NOW)).toBe(0);
  });

  it('limits each session to planned + grace, or the free maximum', () => {
    expect(sessionMinuteLimit(25)).toBe(30);
    expect(sessionMinuteLimit(null)).toBe(FOCUS_FREE_SESSION_MAX_MINUTES);
  });

  it('computes valid minutes with the session and daily caps', () => {
    expect(computeValidMinutes({ activeMs: 20.9 * MIN, plannedMinutes: 25, alreadyTodayMinutes: 0 })).toBe(20);
    expect(computeValidMinutes({ activeMs: 90 * MIN, plannedMinutes: 25, alreadyTodayMinutes: 0 })).toBe(30);
    expect(computeValidMinutes({ activeMs: 90 * MIN, plannedMinutes: 90, alreadyTodayMinutes: 200 })).toBe(40);
    expect(computeValidMinutes({ activeMs: 90 * MIN, plannedMinutes: 90, alreadyTodayMinutes: 300 })).toBe(0);
    expect(computeValidMinutes({ activeMs: -5, plannedMinutes: null, alreadyTodayMinutes: 0 })).toBe(0);
  });

  it('builds local date keys and day bounds', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    const { start, end } = localDayBounds(new Date(2026, 0, 5, 15));
    expect(start).toEqual(new Date(2026, 0, 5));
    expect(end).toEqual(new Date(2026, 0, 6));
  });

  it('totals finished minutes per day, today first, ignoring abandoned', () => {
    const yesterday = new Date(2026, 9, 19, 10).toISOString();
    const totals = buildDailyTotals([
      row({ status: 'finished', valid_minutes: 25 }),
      row({ status: 'finished', valid_minutes: 10 }),
      row({ status: 'abandoned', valid_minutes: 0, started_at: yesterday }),
      row({ status: 'finished', valid_minutes: 50, started_at: yesterday }),
    ], NOW, FOCUS_HISTORY_DAYS);
    expect(totals).toHaveLength(FOCUS_HISTORY_DAYS);
    expect(totals[0]).toEqual({ date: '2026-10-20', minutes: 35 });
    expect(totals[1]).toEqual({ date: '2026-10-19', minutes: 50 });
    expect(totals[6]).toEqual({ date: '2026-10-14', minutes: 0 });
  });
});

describe('getOpenSession', () => {
  it('returns null when there is none and propagates db errors', async () => {
    queue.push(ok(null));
    expect(await getOpenSession(USER, NOW)).toEqual({ ok: true, value: null });
    queue.push(fail());
    expect(await getOpenSession(USER, NOW)).toEqual({ ok: false, code: 'db_error' });
  });

  it('returns a fresh open session', async () => {
    queue.push(ok(row()));
    const result = await getOpenSession(USER, NOW);
    expect(result.ok && result.value?.id).toBe(SESSION_ID);
  });

  it('closes stale sessions with the session cap', async () => {
    const stale = row({ started_at: new Date(NOW.getTime() - 13 * 60 * MIN).toISOString() });
    queue.push(ok(stale), ok([]), ok({ ...stale, status: 'finished', valid_minutes: 30 }));
    expect(await getOpenSession(USER, NOW)).toEqual({ ok: true, value: null });
    expect(updatePayload()).toMatchObject({ status: 'finished', valid_minutes: 30 });
  });

  it('reports a failure while closing a stale session', async () => {
    const stale = row({ started_at: new Date(NOW.getTime() - 13 * 60 * MIN).toISOString() });
    queue.push(ok(stale), fail());
    expect(await getOpenSession(USER, NOW)).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('startFocusSession', () => {
  const input = { userId: USER, kind: 'lectura' as const, plannedMinutes: 25, habitId: null, now: NOW };

  it('creates a running session with server time', async () => {
    queue.push(ok(null), ok(row({ started_at: NOW.toISOString() })));
    const result = await startFocusSession(input);
    expect(result.ok).toBe(true);
    const insert = calls.find((c) => c.method === 'insert')?.args[0] as Record<string, unknown>;
    expect(insert).toMatchObject({ user_id: USER, started_at: NOW.toISOString(), status: 'running', planned_minutes: 25 });
  });

  it('returns conflict with the open session when one exists', async () => {
    queue.push(ok(row()));
    const result = await startFocusSession(input);
    expect(result).toMatchObject({ ok: false, code: 'conflict', open: { id: SESSION_ID } });
  });

  it('propagates errors reading the open session', async () => {
    queue.push(fail());
    expect(await startFocusSession(input)).toEqual({ ok: false, code: 'db_error' });
  });

  it('maps a unique violation race to conflict and other insert errors to db_error', async () => {
    queue.push(ok(null), fail('23505'));
    expect(await startFocusSession(input)).toEqual({ ok: false, code: 'conflict' });
    queue.push(ok(null), fail());
    expect(await startFocusSession(input)).toEqual({ ok: false, code: 'db_error' });
  });

  it.each([
    ['missing habit', ok(null), 'invalid_habit'],
    ['someone else\'s habit', ok({ id: HABIT_ID, user_id: OTHER, tracking_type: 'timer', is_active: true }), 'forbidden'],
    ['non-timer habit', ok({ id: HABIT_ID, user_id: USER, tracking_type: 'binary', is_active: true }), 'invalid_habit'],
    ['inactive habit', ok({ id: HABIT_ID, user_id: USER, tracking_type: 'timer', is_active: false }), 'invalid_habit'],
    ['habit lookup error', fail(), 'db_error'],
  ])('rejects a %s', async (_label, habitResponse, code) => {
    queue.push(ok(null), habitResponse);
    expect(await startFocusSession({ ...input, habitId: HABIT_ID })).toEqual({ ok: false, code });
  });

  it('accepts an owned active timer habit', async () => {
    queue.push(ok(null), ok({ id: HABIT_ID, user_id: USER, tracking_type: 'timer', is_active: true }), ok(row({ habit_id: HABIT_ID })));
    const result = await startFocusSession({ ...input, habitId: HABIT_ID });
    expect(result.ok && result.value.habitId).toBe(HABIT_ID);
  });
});

describe('updateFocusSession', () => {
  const params = (action: Parameters<typeof updateFocusSession>[0]['input']) => ({
    userId: USER, sessionId: SESSION_ID, input: action, now: NOW,
  });

  it('returns not_found, forbidden and db_error when fetching', async () => {
    queue.push(ok(null));
    expect(await updateFocusSession(params({ action: 'pause' }))).toEqual({ ok: false, code: 'not_found' });
    queue.push(ok(row({ user_id: OTHER })));
    expect(await updateFocusSession(params({ action: 'pause' }))).toEqual({ ok: false, code: 'forbidden' });
    queue.push(fail());
    expect(await updateFocusSession(params({ action: 'pause' }))).toEqual({ ok: false, code: 'db_error' });
  });

  it('pauses a running session, guarded by its current status', async () => {
    queue.push(ok(row()), ok(row({ status: 'paused' })));
    const result = await updateFocusSession(params({ action: 'pause' }));
    expect(result.ok && result.value.status).toBe('paused');
    expect(updatePayload()).toMatchObject({ status: 'paused', paused_at: NOW.toISOString() });
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'running')).toBe(true);
  });

  it('resumes a paused session accumulating the pause', async () => {
    const paused = row({ status: 'paused', paused_ms: MIN, paused_at: new Date(NOW.getTime() - 4 * MIN).toISOString() });
    queue.push(ok(paused), ok(row({ paused_ms: 5 * MIN })));
    await updateFocusSession(params({ action: 'resume' }));
    expect(updatePayload()).toMatchObject({ status: 'running', paused_ms: 5 * MIN, paused_at: null });
  });

  it('finishes with server-computed minutes, the daily cap and the note', async () => {
    queue.push(ok(row()), ok([{ valid_minutes: 220 }]), ok(row({ status: 'finished', valid_minutes: 20 })));
    await updateFocusSession(params({ action: 'finish', note: 'Capítulo 3' }));
    expect(updatePayload()).toMatchObject({ status: 'finished', valid_minutes: FOCUS_DAILY_CAP_MINUTES - 220, note: 'Capítulo 3', ended_at: NOW.toISOString() });
  });

  it('finishes a paused session without a note', async () => {
    const paused = row({ status: 'paused', paused_at: new Date(NOW.getTime() - 10 * MIN).toISOString() });
    queue.push(ok(paused), ok(null), ok(row({ status: 'finished' })));
    await updateFocusSession(params({ action: 'finish' }));
    const payload = updatePayload();
    expect(payload).toMatchObject({ valid_minutes: 20, paused_ms: 10 * MIN, paused_at: null });
    expect(payload).not.toHaveProperty('note');
  });

  it('fails finishing when the daily sum cannot be read', async () => {
    queue.push(ok(row()), fail());
    expect(await updateFocusSession(params({ action: 'finish' }))).toEqual({ ok: false, code: 'db_error' });
  });

  it('abandons with zero valid minutes', async () => {
    queue.push(ok(row()), ok(row({ status: 'abandoned' })));
    await updateFocusSession(params({ action: 'abandon' }));
    expect(updatePayload()).toMatchObject({ status: 'abandoned', valid_minutes: 0, ended_at: NOW.toISOString() });
  });

  it('sets or clears the note of a finished session', async () => {
    queue.push(ok(row({ status: 'finished' })), ok(row({ status: 'finished', note: 'Hecho' })));
    await updateFocusSession(params({ action: 'note', note: 'Hecho' }));
    expect(updatePayload()).toMatchObject({ note: 'Hecho' });
    calls.length = 0;
    queue.push(ok(row({ status: 'finished' })), ok(row({ status: 'finished' })));
    await updateFocusSession(params({ action: 'note', note: '' }));
    expect(updatePayload()).toMatchObject({ note: null });
  });

  it.each([
    ['pause', 'paused'],
    ['resume', 'running'],
    ['finish', 'finished'],
    ['abandon', 'abandoned'],
    ['note', 'running'],
  ] as const)('rejects %s from status %s', async (action, status) => {
    queue.push(ok(row({ status })));
    const input = action === 'note' ? { action, note: 'x' } : { action };
    expect(await updateFocusSession(params(input))).toEqual({ ok: false, code: 'conflict' });
  });

  it('reports a concurrent state change and update errors', async () => {
    queue.push(ok(row()), ok(null));
    expect(await updateFocusSession(params({ action: 'pause' }))).toEqual({ ok: false, code: 'conflict' });
    queue.push(ok(row()), fail());
    expect(await updateFocusSession(params({ action: 'pause' }))).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('getFocusHistory', () => {
  it('returns open session, today total and 7 days', async () => {
    queue.push(ok(row()), ok([row({ status: 'finished', valid_minutes: 25 }), row({ status: 'abandoned' })]));
    const result = await getFocusHistory(USER, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.open?.id).toBe(SESSION_ID);
    expect(result.value.todayMinutes).toBe(25);
    expect(result.value.dailyCapMinutes).toBe(FOCUS_DAILY_CAP_MINUTES);
    expect(result.value.days).toHaveLength(FOCUS_HISTORY_DAYS);
    expect(result.value.sessions).toHaveLength(2);
    expect(result.value.serverNow).toBe(NOW.toISOString());
  });

  it('handles empty data and errors', async () => {
    queue.push(ok(null), ok(null));
    const empty = await getFocusHistory(USER, NOW);
    expect(empty.ok && empty.value.todayMinutes).toBe(0);
    queue.push(ok(null), fail());
    expect(await getFocusHistory(USER, NOW)).toEqual({ ok: false, code: 'db_error' });
    queue.push(fail());
    expect(await getFocusHistory(USER, NOW)).toEqual({ ok: false, code: 'db_error' });
  });
});
