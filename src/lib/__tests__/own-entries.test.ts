import { describe, it, expect, vi, beforeEach } from 'vitest';

interface QueryResult {
  readonly data: unknown;
  readonly error: { message: string } | null;
}

const { calls, results, mockLoggerError } = vi.hoisted(() => ({
  calls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  results: { entries: [] as QueryResult[], objectives: [] as QueryResult[] },
  mockLoggerError: vi.fn(),
}));

vi.mock('@/lib/supabase-admin', () => {
  const builder = (table: 'entries' | 'objectives'): Record<string, unknown> => {
    calls.push({ table, method: 'from', args: [] });
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'gte', 'lt', 'order', 'limit']) {
      b[m] = (...args: unknown[]) => {
        calls.push({ table, method: m, args });
        return b;
      };
    }
    b.then = (ok: (v: QueryResult) => unknown, ko: (e: unknown) => unknown) =>
      Promise.resolve(results[table].shift() ?? { data: [], error: null }).then(ok, ko);
    return b;
  };
  return { supabaseAdmin: { from: builder } };
});
vi.mock('@/lib/logger', () => ({ logger: { error: mockLoggerError, warn: vi.fn(), info: vi.fn() } }));

import {
  OBJECTIVES_ENTRY_CHUNK_SIZE,
  OWN_ENTRIES_MAX_LIMIT,
  chunk,
  fetchOwnEntries,
  ownEntriesQuerySchema,
  presetUsesStatsWindow,
  resolveFromDate,
  type OwnEntriesQuery,
} from '../own-entries';

const USER = '550e8400-e29b-41d4-a716-446655440000';
const ENTRY = '550e8400-e29b-41d4-a716-446655440001';

function query(overrides: Partial<OwnEntriesQuery> = {}): OwnEntriesQuery {
  return { fields: 'list', limit: OWN_ENTRIES_MAX_LIMIT, ...overrides };
}

function callsFor(table: string, method: string): unknown[][] {
  return calls.filter(c => c.table === table && c.method === method).map(c => c.args);
}

beforeEach(() => {
  calls.length = 0;
  results.entries = [];
  results.objectives = [];
  vi.clearAllMocks();
});

describe('ownEntriesQuerySchema', () => {
  it('defaults to the list preset with the max limit', () => {
    const parsed = ownEntriesQuerySchema.safeParse({});
    expect(parsed.success && parsed.data).toEqual({ fields: 'list', limit: OWN_ENTRIES_MAX_LIMIT });
  });

  it('accepts ISO datetimes, plain dates, a franja, an entryId and a numeric-string limit', () => {
    const parsed = ownEntriesQuerySchema.safeParse({
      from: '2026-10-01',
      to: '2026-10-21T10:00:00.000Z',
      franja: 'NOCHE',
      entryId: ENTRY,
      fields: 'activity',
      limit: '50',
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.limit).toBe(50);
  });

  it.each([
    [{ fields: 'everything' }, 'fields'],
    [{ limit: '0' }, 'limit'],
    [{ limit: String(OWN_ENTRIES_MAX_LIMIT + 1) }, 'limit'],
    [{ limit: '1.5' }, 'limit'],
    [{ from: 'yesterday' }, 'from'],
    [{ from: '2026-13-45' }, 'from'],
    [{ franja: 'TARDE' }, 'franja'],
    [{ entryId: 'not-a-uuid' }, 'entryId'],
    [{ from: '2026-10-21', to: '2026-10-01' }, 'to'],
    [{ from: '2026-10-21', to: '2026-10-21' }, 'to'],
  ])('rejects %o', (input, field) => {
    const parsed = ownEntriesQuerySchema.safeParse(input);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.flatten().fieldErrors).toHaveProperty(field);
  });

  it('rejects unknown params (no user_id override, no column picking)', () => {
    expect(ownEntriesQuerySchema.safeParse({ user_id: USER }).success).toBe(false);
    expect(ownEntriesQuerySchema.safeParse({ select: 'ip' }).success).toBe(false);
  });
});

describe('presetUsesStatsWindow / resolveFromDate', () => {
  it('only clips the activity (stats) preset', () => {
    expect(presetUsesStatsWindow('activity')).toBe(true);
    expect(presetUsesStatsWindow('list')).toBe(false);
    expect(presetUsesStatsWindow('dates')).toBe(false);
    expect(presetUsesStatsWindow('memories')).toBe(false);
  });

  it('clamps activity to the plan window and leaves the rest untouched', () => {
    expect(resolveFromDate(query({ fields: 'activity' }), '2026-09-22')).toBe('2026-09-22');
    expect(resolveFromDate(query({ fields: 'activity', from: '2026-01-01' }), '2026-09-22')).toBe('2026-09-22');
    expect(resolveFromDate(query({ fields: 'activity', from: '2026-10-01T00:00:00.000Z' }), '2026-09-22'))
      .toBe('2026-10-01T00:00:00.000Z');
    expect(resolveFromDate(query({ fields: 'activity', from: '2026-01-01' }), null)).toBe('2026-01-01');
    expect(resolveFromDate(query({ fields: 'dates', from: '2025-01-01' }), '2026-09-22')).toBe('2025-01-01');
    expect(resolveFromDate(query({ fields: 'list' }), '2026-09-22')).toBeUndefined();
  });
});

describe('chunk', () => {
  it('splits into fixed-size slices', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
});

describe('fetchOwnEntries', () => {
  it('always scopes to the session user, non-guest, with explicit columns (never ip)', async () => {
    results.entries.push({ data: [], error: null });
    const result = await fetchOwnEntries({ userId: USER, query: query({ fields: 'dates' }), windowStart: null });

    expect(result).toEqual({ ok: true, entries: [] });
    const [select] = callsFor('entries', 'select')[0] as [string];
    expect(select).toBe('id, fecha, franja');
    expect(select).not.toMatch(/\bip\b|\*/);
    expect(callsFor('entries', 'eq')).toEqual([['user_id', USER], ['guest', false]]);
    expect(callsFor('entries', 'order')).toEqual([['fecha', { ascending: false }]]);
    expect(callsFor('entries', 'limit')).toEqual([[OWN_ENTRIES_MAX_LIMIT]]);
    expect(callsFor('entries', 'gte')).toEqual([]);
    expect(calls.some(c => c.table === 'objectives')).toBe(false);
  });

  it('applies from/to (exclusive)/franja/entryId filters', async () => {
    await fetchOwnEntries({
      userId: USER,
      query: query({ fields: 'dates', from: '2026-10-21T00:00:00.000Z', to: '2026-10-22T00:00:00.000Z', franja: 'DIA', entryId: ENTRY, limit: 1 }),
      windowStart: null,
    });
    expect(callsFor('entries', 'gte')).toEqual([['fecha', '2026-10-21T00:00:00.000Z']]);
    expect(callsFor('entries', 'lt')).toEqual([['fecha', '2026-10-22T00:00:00.000Z']]);
    expect(callsFor('entries', 'eq')).toContainEqual(['franja', 'DIA']);
    expect(callsFor('entries', 'eq')).toContainEqual(['id', ENTRY]);
    expect(callsFor('entries', 'limit')).toEqual([[1]]);
  });

  it('returns private entries with their objectives for the list preset', async () => {
    results.entries.push({
      data: [
        { id: 'e1', mensaje: 'privado', fecha: '2026-10-21T09:00:00Z', franja: 'DIA', is_private: true, mood: null, edited: false },
        { id: 'e2', mensaje: 'noche', fecha: '2026-10-20T22:00:00Z', franja: 'NOCHE', is_private: false, mood: 'calm', edited: false },
      ],
      error: null,
    });
    results.objectives.push({
      data: [
        { id: 'o1', entry_id: 'e1', text: 'Leer', done: true },
        { id: 'o2', entry_id: 'e1', text: 'Andar', done: false },
      ],
      error: null,
    });

    const result = await fetchOwnEntries({ userId: USER, query: query(), windowStart: null });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entries[0]).toMatchObject({ id: 'e1', is_private: true });
    expect(result.entries[0].objectives).toHaveLength(2);
    expect(result.entries[1].objectives).toEqual([]);
    expect(callsFor('entries', 'select')[0]).toEqual(['id, mensaje, fecha, franja, is_private, mood, edited']);
    expect(callsFor('objectives', 'select')[0]).toEqual(['id, entry_id, text, done']);
    expect(callsFor('objectives', 'eq')).toEqual([['user_id', USER]]);
    expect(callsFor('objectives', 'in')).toEqual([['entry_id', ['e1', 'e2']]]);
  });

  it('clips the activity preset to the plan window and attaches objective dates', async () => {
    results.entries.push({ data: [{ id: 'e1', fecha: '2026-10-21T09:00:00Z', franja: 'DIA', mood: 'happy' }], error: null });
    results.objectives.push({ data: [{ id: 'o1', entry_id: 'e1', done: true, created_at: '2026-10-21T09:00:00Z' }], error: null });

    const result = await fetchOwnEntries({ userId: USER, query: query({ fields: 'activity', from: '2026-01-01' }), windowStart: '2026-09-22' });

    expect(callsFor('entries', 'gte')).toEqual([['fecha', '2026-09-22']]);
    expect(callsFor('objectives', 'select')[0]).toEqual(['id, entry_id, done, created_at']);
    expect(result.ok && result.entries[0].objectives).toHaveLength(1);
  });

  it('orders memories chronologically and skips objectives', async () => {
    await fetchOwnEntries({ userId: USER, query: query({ fields: 'memories' }), windowStart: '2026-09-22' });
    expect(callsFor('entries', 'select')[0]).toEqual(['id, mensaje, fecha, franja, mood']);
    expect(callsFor('entries', 'order')).toEqual([['fecha', { ascending: true }]]);
    expect(callsFor('entries', 'gte')).toEqual([]);
    expect(calls.some(c => c.table === 'objectives')).toBe(false);
  });

  it('queries objectives in chunks so the URL stays small', async () => {
    const ids = Array.from({ length: OBJECTIVES_ENTRY_CHUNK_SIZE + 1 }, (_, i) => `e${i}`);
    results.entries.push({ data: ids.map(id => ({ id, fecha: '2026-10-21T09:00:00Z', franja: 'DIA', mood: null })), error: null });

    await fetchOwnEntries({ userId: USER, query: query({ fields: 'activity' }), windowStart: null });

    const inCalls = callsFor('objectives', 'in') as Array<[string, string[]]>;
    expect(inCalls).toHaveLength(2);
    expect(inCalls[0][1]).toHaveLength(OBJECTIVES_ENTRY_CHUNK_SIZE);
    expect(inCalls[1][1]).toEqual([`e${OBJECTIVES_ENTRY_CHUNK_SIZE}`]);
  });

  it('skips the objectives query when there are no entries', async () => {
    results.entries.push({ data: null, error: null });
    const result = await fetchOwnEntries({ userId: USER, query: query(), windowStart: null });
    expect(result).toEqual({ ok: true, entries: [] });
    expect(calls.some(c => c.table === 'objectives')).toBe(false);
  });

  it('degrades to empty objectives (and logs) when an objectives chunk fails', async () => {
    results.entries.push({ data: [{ id: 'e1', mensaje: 'x', fecha: '2026-10-21T09:00:00Z', franja: 'DIA' }], error: null });
    results.objectives.push({ data: null, error: { message: 'boom' } });

    const result = await fetchOwnEntries({ userId: USER, query: query(), windowStart: null });

    expect(result.ok && result.entries[0].objectives).toEqual([]);
    expect(mockLoggerError).toHaveBeenCalledWith('Error fetching own objectives', { detail: 'boom' });
  });

  it('treats a null objectives page as empty', async () => {
    results.entries.push({ data: [{ id: 'e1', mensaje: 'x', fecha: '2026-10-21T09:00:00Z', franja: 'DIA' }], error: null });
    results.objectives.push({ data: null, error: null });
    const result = await fetchOwnEntries({ userId: USER, query: query(), windowStart: null });
    expect(result.ok && result.entries[0].objectives).toEqual([]);
  });

  it('reports failure (and logs) when the entries query fails', async () => {
    results.entries.push({ data: null, error: { message: 'db down' } });
    const result = await fetchOwnEntries({ userId: USER, query: query(), windowStart: null });
    expect(result).toEqual({ ok: false });
    expect(mockLoggerError).toHaveBeenCalledWith('Error fetching own entries', { detail: 'db down', preset: 'list' });
  });
});
