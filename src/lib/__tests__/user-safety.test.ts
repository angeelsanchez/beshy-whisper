import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import {
  getBlockRelations,
  getHiddenUserIds,
  isBlockedBetween,
  blockUser,
  unblockUser,
  createReport,
  listReports,
  updateReport,
  MAX_REPORTS_PER_DAY,
  SAFETY_ERRORS,
} from '../user-safety';

type Result = { data?: unknown; error?: { message: string } | null; count?: number | null };
type Builder = Record<string, ReturnType<typeof vi.fn>> & { then: (r: (v: Result) => unknown) => Promise<unknown> };

const CHAIN_METHODS = ['select', 'eq', 'or', 'in', 'gte', 'order', 'limit', 'upsert', 'delete', 'update', 'insert', 'is'];

function chain(result: Result): Builder {
  const b = {} as Builder;
  for (const m of CHAIN_METHODS) b[m] = vi.fn(() => b);
  b.maybeSingle = vi.fn(() => Promise.resolve(result));
  b.single = vi.fn(() => Promise.resolve(result));
  b.then = (resolve) => Promise.resolve(result).then(resolve);
  return b;
}

function queue(...results: Result[]): Builder[] {
  const builders = results.map(chain);
  builders.forEach((b) => mockFrom.mockReturnValueOnce(b));
  return builders;
}

const ME = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const THIRD = '33333333-3333-3333-3333-333333333333';
const ENTRY = '44444444-4444-4444-4444-444444444444';
const REPORT = '55555555-5555-5555-5555-555555555555';

beforeEach(() => {
  mockFrom.mockReset();
});

describe('SAFETY_ERRORS', () => {
  it('maps rate limiting to 429', () => {
    expect(SAFETY_ERRORS.rate_limited.status).toBe(429);
  });
});

describe('getBlockRelations / getHiddenUserIds', () => {
  it('splits rows into blocked and blockedBy', async () => {
    queue({
      data: [
        { blocker_id: ME, blocked_id: OTHER },
        { blocker_id: THIRD, blocked_id: ME },
      ],
      error: null,
    });
    expect(await getBlockRelations(ME)).toEqual({ blocked: [OTHER], blockedBy: [THIRD] });
  });

  it('returns empty lists on error and when data is null', async () => {
    queue({ data: null, error: { message: 'boom' } }, { data: null, error: null });
    expect(await getBlockRelations(ME)).toEqual({ blocked: [], blockedBy: [] });
    expect(await getBlockRelations(ME)).toEqual({ blocked: [], blockedBy: [] });
  });

  it('getHiddenUserIds unions both directions', async () => {
    queue({ data: [{ blocker_id: ME, blocked_id: OTHER }, { blocker_id: THIRD, blocked_id: ME }], error: null });
    const hidden = await getHiddenUserIds(ME);
    expect([...hidden].sort()).toEqual([OTHER, THIRD]);
  });
});

describe('isBlockedBetween', () => {
  it('true when a row exists', async () => {
    queue({ data: [{ blocker_id: OTHER }], error: null });
    expect(await isBlockedBetween(ME, OTHER)).toBe(true);
  });

  it('false when no rows (or null data)', async () => {
    queue({ data: [], error: null }, { data: null, error: null });
    expect(await isBlockedBetween(ME, OTHER)).toBe(false);
    expect(await isBlockedBetween(ME, OTHER)).toBe(false);
  });

  it('fails closed on error', async () => {
    queue({ data: null, error: { message: 'boom' } });
    expect(await isBlockedBetween(ME, OTHER)).toBe(true);
  });
});

describe('blockUser', () => {
  it('rejects self-block', async () => {
    expect(await blockUser(ME, ME)).toEqual({ ok: false, code: 'self' });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('404 when target does not exist', async () => {
    queue({ data: null });
    expect(await blockUser(ME, OTHER)).toEqual({ ok: false, code: 'not_found' });
  });

  it('upserts the block and removes follows both ways', async () => {
    const [, blocks, follows] = queue({ data: { id: OTHER } }, { error: null }, { error: null });
    expect(await blockUser(ME, OTHER)).toEqual({ ok: true, data: undefined });
    expect(blocks.upsert).toHaveBeenCalledWith(
      { blocker_id: ME, blocked_id: OTHER },
      { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true },
    );
    expect(follows.delete).toHaveBeenCalled();
    expect(mockFrom).toHaveBeenNthCalledWith(3, 'follows');
  });

  it('still succeeds when follow cleanup fails', async () => {
    queue({ data: { id: OTHER } }, { error: null }, { error: { message: 'x' } });
    expect((await blockUser(ME, OTHER)).ok).toBe(true);
  });

  it('db_error when the upsert fails', async () => {
    queue({ data: { id: OTHER } }, { error: { message: 'x' } });
    expect(await blockUser(ME, OTHER)).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('unblockUser', () => {
  it('rejects self', async () => {
    expect(await unblockUser(ME, ME)).toEqual({ ok: false, code: 'self' });
  });

  it('deletes only the viewer-owned block', async () => {
    const [b] = queue({ error: null });
    expect(await unblockUser(ME, OTHER)).toEqual({ ok: true, data: undefined });
    expect(b.eq).toHaveBeenCalledWith('blocker_id', ME);
    expect(b.eq).toHaveBeenCalledWith('blocked_id', OTHER);
  });

  it('db_error on failure', async () => {
    queue({ error: { message: 'x' } });
    expect(await unblockUser(ME, OTHER)).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('createReport', () => {
  const base = { reporterId: ME, targetUserId: OTHER, reason: 'spam' as const };

  it('rejects self-report', async () => {
    expect(await createReport({ ...base, targetUserId: ME })).toEqual({ ok: false, code: 'self' });
  });

  it('not_found when target missing', async () => {
    queue({ data: null });
    expect(await createReport(base)).toEqual({ ok: false, code: 'not_found' });
  });

  it('entry_mismatch when entry belongs to someone else or does not exist', async () => {
    queue({ data: { id: OTHER } }, { data: { user_id: THIRD } });
    expect(await createReport({ ...base, entryId: ENTRY })).toEqual({ ok: false, code: 'entry_mismatch' });
    queue({ data: { id: OTHER } }, { data: null });
    expect(await createReport({ ...base, entryId: ENTRY })).toEqual({ ok: false, code: 'entry_mismatch' });
  });

  it('rate_limited at the daily cap', async () => {
    queue({ data: { id: OTHER } }, { count: MAX_REPORTS_PER_DAY, error: null });
    expect(await createReport(base)).toEqual({ ok: false, code: 'rate_limited' });
  });

  it('db_error when the count fails', async () => {
    queue({ data: { id: OTHER } }, { count: null, error: { message: 'x' } });
    expect(await createReport(base)).toEqual({ ok: false, code: 'db_error' });
  });

  it('inserts with entry and details', async () => {
    const [, , , insert] = queue(
      { data: { id: OTHER } },
      { data: { user_id: OTHER } },
      { count: 0, error: null },
      { data: { id: REPORT }, error: null },
    );
    const result = await createReport({ ...base, entryId: ENTRY, details: 'texto' });
    expect(result).toEqual({ ok: true, data: { id: REPORT } });
    expect(insert.insert).toHaveBeenCalledWith({
      reporter_id: ME,
      target_user_id: OTHER,
      entry_id: ENTRY,
      reason: 'spam',
      details: 'texto',
    });
  });

  it('stores nulls when entry/details omitted and count is null', async () => {
    const [, , insert] = queue({ data: { id: OTHER } }, { count: null, error: null }, { data: { id: REPORT }, error: null });
    await createReport({ ...base, details: '' });
    expect(insert.insert).toHaveBeenCalledWith(expect.objectContaining({ entry_id: null, details: null }));
  });

  it('db_error when insert fails', async () => {
    queue({ data: { id: OTHER } }, { count: 0, error: null }, { data: null, error: { message: 'x' } });
    expect(await createReport(base)).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('listReports', () => {
  const row = {
    id: REPORT,
    reporter_id: ME,
    target_user_id: OTHER,
    entry_id: ENTRY,
    reason: 'acoso',
    details: null,
    status: 'open',
    created_at: '2026-10-20T10:00:00Z',
  };

  it('db_error on failure', async () => {
    queue({ data: null, error: { message: 'x' } });
    expect(await listReports('open')).toEqual({ ok: false, code: 'db_error' });
  });

  it('empty list without extra queries (null data)', async () => {
    queue({ data: null, error: null });
    expect(await listReports('open')).toEqual({ ok: true, data: [] });
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  it('joins users and entries', async () => {
    queue(
      { data: [row], error: null },
      { data: [{ id: ME, alias: 'me', name: 'Me' }, { id: OTHER, alias: 'other', name: 'Other' }] },
      { data: [{ id: ENTRY, mensaje: 'hola', hidden_at: null }] },
    );
    const result = await listReports('open');
    expect(result).toEqual({
      ok: true,
      data: [
        {
          id: REPORT,
          reason: 'acoso',
          details: null,
          status: 'open',
          createdAt: row.created_at,
          reporter: { id: ME, alias: 'me' },
          target: { id: OTHER, alias: 'other', name: 'Other' },
          entry: { id: ENTRY, mensaje: 'hola', hiddenAt: null },
        },
      ],
    });
  });

  it('handles missing users and reports without entry', async () => {
    queue({ data: [{ ...row, entry_id: null }], error: null }, { data: null });
    const result = await listReports('reviewed');
    expect(result.ok && result.data[0]).toMatchObject({
      reporter: { id: ME, alias: null },
      target: { id: OTHER, alias: null, name: null },
      entry: null,
    });
  });

  it('entry deleted after report → entry null', async () => {
    queue({ data: [row], error: null }, { data: [] }, { data: null });
    const result = await listReports('open');
    expect(result.ok && result.data[0].entry).toBeNull();
  });
});

describe('updateReport', () => {
  const input = { reportId: REPORT, adminId: ME, status: 'reviewed' as const, hideEntry: false };

  it('not_found when report missing', async () => {
    queue({ data: null });
    expect(await updateReport(input)).toEqual({ ok: false, code: 'not_found' });
  });

  it('entry_mismatch when hiding a report without entry', async () => {
    queue({ data: { id: REPORT, entry_id: null } });
    expect(await updateReport({ ...input, hideEntry: true })).toEqual({ ok: false, code: 'entry_mismatch' });
  });

  it('marks reviewed', async () => {
    const [, upd] = queue({ data: { id: REPORT, entry_id: ENTRY } }, { error: null });
    expect(await updateReport(input)).toEqual({ ok: true, data: undefined });
    expect(upd.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'reviewed', reviewed_by: ME }));
  });

  it('hides the entry and forces actioned', async () => {
    const [, entry, upd] = queue({ data: { id: REPORT, entry_id: ENTRY } }, { error: null }, { error: null });
    expect(await updateReport({ ...input, hideEntry: true })).toEqual({ ok: true, data: undefined });
    expect(entry.update).toHaveBeenCalledWith({ hidden_at: expect.any(String) });
    expect(entry.is).toHaveBeenCalledWith('hidden_at', null);
    expect(upd.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'actioned' }));
  });

  it('db_error when hiding fails', async () => {
    queue({ data: { id: REPORT, entry_id: ENTRY } }, { error: { message: 'x' } });
    expect(await updateReport({ ...input, hideEntry: true })).toEqual({ ok: false, code: 'db_error' });
  });

  it('db_error when status update fails', async () => {
    queue({ data: { id: REPORT, entry_id: ENTRY } }, { error: { message: 'x' } });
    expect(await updateReport(input)).toEqual({ ok: false, code: 'db_error' });
  });
});
