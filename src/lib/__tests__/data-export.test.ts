import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

interface TableState {
  rows: Record<string, unknown>[];
  error: { message: string } | null;
}

const state = vi.hoisted(() => ({
  tables: {} as Record<string, TableState>,
  calls: [] as { table: string; method: string; args: unknown[] }[],
}));

vi.mock('@/lib/supabase-admin', () => {
  function builder(table: string): Record<string, unknown> {
    const record = (method: string, args: unknown[]): void => {
      state.calls.push({ table, method, args });
    };
    const current = (): TableState => state.tables[table] ?? { rows: [], error: null };
    const b: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'or', 'order']) {
      b[method] = (...args: unknown[]) => {
        record(method, args);
        return b;
      };
    }
    b.range = (from: number, to: number) => {
      record('range', [from, to]);
      const { rows, error } = current();
      return Promise.resolve(error ? { data: null, error } : { data: rows.slice(from, to + 1), error: null });
    };
    b.maybeSingle = () => {
      const { rows, error } = current();
      return Promise.resolve(error ? { data: null, error } : { data: rows[0] ?? null, error: null });
    };
    return b;
  }
  return { supabaseAdmin: { from: (table: string) => builder(table) } };
});

import {
  buildUserDataExport,
  claimExportSlot,
  releaseExportSlot,
  redactRow,
  exportFileName,
  DataExportError,
  EXPORT_PAGE_SIZE,
  EXPORT_MAX_ROWS_PER_SECTION,
  EXPORT_RATE_LIMIT_MS,
  EXPORT_SECTIONS,
} from '../data-export';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const NOW = new Date('2026-10-20T08:00:00Z');

function setTable(table: string, rows: Record<string, unknown>[], error: { message: string } | null = null): void {
  state.tables[table] = { rows, error };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.tables = {};
  state.calls = [];
});

describe('redactRow', () => {
  it('drops secrets and internal ids but keeps content', () => {
    expect(
      redactRow({ id: 'u', email: 'a@b.c', password_hash: 'x', reset_token: 't', ip: '1.2.3.4', stripe_customer_id: 'cus' })
    ).toEqual({ id: 'u', email: 'a@b.c' });
  });
});

describe('buildUserDataExport', () => {
  it('collects profile, subscription and every section for the user', async () => {
    setTable('users', [{ id: USER_ID, name: 'Ana', password_hash: 'secret', google_id: 'g' }]);
    setTable('subscriptions', [{ plan_code: 'plus', status: 'active' }]);
    setTable('entries', [{ id: 'e1', mensaje: 'hola', ip: '1.1.1.1' }]);

    const result = await buildUserDataExport(USER_ID, NOW);

    expect(result.format).toBe('beshy-whisper-export');
    expect(result.version).toBe(1);
    expect(result.exportedAt).toBe(NOW.toISOString());
    expect(result.profile).toEqual({ id: USER_ID, name: 'Ana' });
    expect(result.subscription).toEqual({ plan_code: 'plus', status: 'active' });
    expect(result.data.whispers).toEqual([{ id: 'e1', mensaje: 'hola' }]);
    expect(Object.keys(result.data)).toHaveLength(EXPORT_SECTIONS.length);
    expect(result.unavailableSections).toEqual([]);
    expect(result.truncatedSections).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('filters by the user id and uses an OR filter for habit partners', async () => {
    await buildUserDataExport(USER_ID, NOW);

    expect(state.calls).toContainEqual({ table: 'entries', method: 'eq', args: ['user_id', USER_ID] });
    expect(state.calls).toContainEqual({ table: 'direct_messages', method: 'eq', args: ['sender_id', USER_ID] });
    expect(state.calls).toContainEqual({
      table: 'habit_links',
      method: 'or',
      args: [`requester_id.eq.${USER_ID},responder_id.eq.${USER_ID}`],
    });
    expect(state.calls).toContainEqual({ table: 'follows', method: 'order', args: ['following_id', { ascending: true }] });
  });

  it('returns null profile and subscription when rows are missing', async () => {
    const result = await buildUserDataExport(USER_ID, NOW);
    expect(result.profile).toBeNull();
    expect(result.subscription).toBeNull();
  });

  it('paginates until a short page', async () => {
    const rows = Array.from({ length: EXPORT_PAGE_SIZE + 5 }, (_, i) => ({ id: `e${i}` }));
    setTable('entries', rows);

    const result = await buildUserDataExport(USER_ID, NOW);

    expect(result.data.whispers).toHaveLength(EXPORT_PAGE_SIZE + 5);
    const ranges = state.calls.filter(c => c.table === 'entries' && c.method === 'range');
    expect(ranges.map(c => c.args)).toEqual([
      [0, EXPORT_PAGE_SIZE - 1],
      [EXPORT_PAGE_SIZE, 2 * EXPORT_PAGE_SIZE - 1],
    ]);
  });

  it('marks a section as truncated at the row cap', async () => {
    setTable('habit_logs', Array.from({ length: EXPORT_MAX_ROWS_PER_SECTION + 1 }, (_, i) => ({ id: i })));

    const result = await buildUserDataExport(USER_ID, NOW);

    expect(result.data.habitLogs).toHaveLength(EXPORT_MAX_ROWS_PER_SECTION);
    expect(result.truncatedSections).toEqual(['habitLogs']);
  });

  it('skips optional sections whose table is unavailable', async () => {
    setTable('focus_sessions', [], { message: 'relation does not exist' });

    const result = await buildUserDataExport(USER_ID, NOW);

    expect(result.unavailableSections).toEqual(['focusSessions']);
    expect(result.data.focusSessions).toBeUndefined();
    expect(mockLogger.warn).toHaveBeenCalledWith('Optional export section unavailable', { section: 'focusSessions' });
  });

  it('throws when a required section fails', async () => {
    setTable('entries', [], { message: 'db down' });
    await expect(buildUserDataExport(USER_ID, NOW)).rejects.toBeInstanceOf(DataExportError);
  });

  it('throws when the profile read fails', async () => {
    setTable('users', [], { message: 'db down' });
    await expect(buildUserDataExport(USER_ID, NOW)).rejects.toThrow('Export section users failed: db down');
  });

  it('defaults exportedAt to now', async () => {
    const result = await buildUserDataExport(USER_ID);
    expect(Number.isNaN(Date.parse(result.exportedAt))).toBe(false);
  });
});

describe('exportFileName', () => {
  it('includes the export date', () => {
    expect(exportFileName(NOW)).toBe('beshy-whisper-datos-2026-10-20.json');
  });

  it('defaults to today', () => {
    expect(exportFileName()).toMatch(/^beshy-whisper-datos-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

describe('claimExportSlot', () => {
  it('allows one export per minute per user', () => {
    const user = 'rate-user-1';
    const t0 = 1_000_000;
    expect(claimExportSlot(user, t0)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(claimExportSlot(user, t0 + 1_000)).toEqual({ allowed: false, retryAfterSeconds: 59 });
    expect(claimExportSlot(user, t0 + EXPORT_RATE_LIMIT_MS).allowed).toBe(true);
  });

  it('does not share the limit between users', () => {
    const t0 = 2_000_000;
    expect(claimExportSlot('rate-user-2', t0).allowed).toBe(true);
    expect(claimExportSlot('rate-user-3', t0).allowed).toBe(true);
  });

  it('frees the slot after releaseExportSlot', () => {
    const t0 = 3_000_000;
    claimExportSlot('rate-user-4', t0);
    releaseExportSlot('rate-user-4');
    expect(claimExportSlot('rate-user-4', t0 + 1).allowed).toBe(true);
  });

  it('prunes expired entries once the map grows', () => {
    const t0 = 4_000_000;
    for (let i = 0; i < 1000; i++) claimExportSlot(`bulk-${i}`, t0);
    expect(claimExportSlot('bulk-0', t0 + EXPORT_RATE_LIMIT_MS).allowed).toBe(true);
    expect(claimExportSlot('bulk-1', t0 + EXPORT_RATE_LIMIT_MS + 1).allowed).toBe(true);
  });

  it('defaults to the current time', () => {
    expect(claimExportSlot('rate-user-now').allowed).toBe(true);
    expect(claimExportSlot('rate-user-now').allowed).toBe(false);
  });
});
