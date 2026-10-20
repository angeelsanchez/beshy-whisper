import { describe, it, expect, vi, beforeEach } from 'vitest';

const { db, mockLogger } = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: (table: string) => db.current.from(table) },
}));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import { MAX_FROG_STEPS } from '@/lib/frogs';
import {
  FrogStoreError,
  addFrogSteps,
  areHabitPartners,
  claimNudge,
  createFrog,
  createShare,
  deleteFrog,
  deleteFrogStep,
  deleteShare,
  getFrogSettings,
  getFrogStepRows,
  getFrogWithSteps,
  getFrogsByDates,
  getFrogsForUsersOnDate,
  getOwnedFrog,
  getShareForUser,
  getPartnerSummaries,
  listEnabledNudgeSettings,
  listFrogHistory,
  listFrogsInRange,
  listHabitPartners,
  releaseNudge,
  saveFrogSettings,
  updateFrog,
  updateFrogStep,
  updateShare,
} from '@/lib/frogs-store';

const USER = 'u1';
const DB_ERROR = { error: { message: 'boom' } };
const frogRow = {
  id: 'f1', user_id: USER, frog_date: '2026-10-20', title: 'T', first_step: 'S', barrier: null,
  status: 'pending', first_step_done_at: null, done_at: null, feeling: null, created_at: '2026-10-20T08:00:00Z',
};
const stepRow = (id: string, parent: string | null, depth: number, position: number) => ({
  id, frog_id: 'f1', parent_id: parent, depth, text: id, done: false, position,
});
const share = { id: 's1', owner_id: 'u1', partner_id: 'u2', status: 'pending', owner_shares_content: false, partner_shares_content: false };

function callsFor(table: string, method: string): unknown[][] {
  return db.current.calls.filter((c) => c.table === table && c.method === method).map((c) => c.args);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.current = createSupabaseChainMock();
});

describe('frog reads', () => {
  it('gets an owned frog filtered by user', async () => {
    db.current.queue('frogs', { data: frogRow });
    expect(await getOwnedFrog(USER, 'f1')).toEqual(frogRow);
    expect(callsFor('frogs', 'eq')).toEqual([['id', 'f1'], ['user_id', USER]]);
    expect(await getOwnedFrog(USER, 'f1')).toBeNull();
  });

  it('throws a FrogStoreError on db errors', async () => {
    db.current.queue('frogs', DB_ERROR);
    await expect(getOwnedFrog(USER, 'f1')).rejects.toBeInstanceOf(FrogStoreError);
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it('skips the step query for no frogs and returns [] for null data', async () => {
    expect(await getFrogStepRows([])).toEqual([]);
    expect(await getFrogStepRows(['f1'])).toEqual([]);
    db.current.queue('frog_steps', DB_ERROR);
    await expect(getFrogStepRows(['f1'])).rejects.toThrow();
  });

  it('loads frogs by date with their steps', async () => {
    db.current.queue('frogs', { data: [frogRow, { ...frogRow, id: 'f2', frog_date: '2026-10-21' }] });
    db.current.queue('frog_steps', { data: [stepRow('a', null, 1, 0)] });
    const frogs = await getFrogsByDates(USER, ['2026-10-20', '2026-10-21']);
    expect(frogs[0].steps).toHaveLength(1);
    expect(frogs[1].steps).toHaveLength(0);
  });

  it('handles null frog lists and errors by date', async () => {
    expect(await getFrogsByDates(USER, ['2026-10-20'])).toEqual([]);
    db.current.queue('frogs', DB_ERROR);
    await expect(getFrogsByDates(USER, ['2026-10-20'])).rejects.toThrow();
  });

  it('maps a frog with its steps', async () => {
    db.current.queue('frog_steps', { data: [stepRow('a', null, 1, 0)] });
    expect((await getFrogWithSteps(frogRow as never)).steps[0].id).toBe('a');
  });
});

describe('frog writes', () => {
  const input = { userId: USER, date: '2026-10-20', title: 'T', firstStep: 'S', barrier: null };

  it('creates a frog, reports duplicates and throws on other errors', async () => {
    db.current.queue('frogs', { data: frogRow }, { error: { code: '23505', message: 'dup' } }, DB_ERROR);
    expect(await createFrog(input)).toMatchObject({ id: 'f1' });
    expect(await createFrog(input)).toBe('exists');
    await expect(createFrog(input)).rejects.toThrow();
  });

  it('updates with ownership filter and stamps updated_at', async () => {
    db.current.queue('frogs', { data: frogRow }, DB_ERROR);
    expect(await updateFrog(USER, 'f1', { title: 'N' })).toEqual(frogRow);
    expect(callsFor('frogs', 'update')[0][0]).toMatchObject({ title: 'N', updated_at: expect.any(String) });
    await expect(updateFrog(USER, 'f1', {})).rejects.toThrow();
  });

  it('deletes with ownership filter', async () => {
    db.current.queue('frogs', { data: null }, DB_ERROR);
    await deleteFrog(USER, 'f1');
    expect(callsFor('frogs', 'eq')).toEqual([['id', 'f1'], ['user_id', USER]]);
    await expect(deleteFrog(USER, 'f1')).rejects.toThrow();
  });
});

describe('addFrogSteps', () => {
  const base = { userId: USER, frogId: 'f1', parentId: null, texts: ['uno', 'dos'] };

  it('appends root steps after the last position', async () => {
    db.current.queue('frog_steps', { data: [stepRow('a', null, 1, 4)] }, { data: [stepRow('n', null, 1, 5)] });
    expect(await addFrogSteps(base)).toHaveLength(1);
    expect(callsFor('frog_steps', 'insert')[0][0]).toEqual([
      { frog_id: 'f1', user_id: USER, parent_id: null, depth: 1, text: 'uno', position: 5 },
      { frog_id: 'f1', user_id: USER, parent_id: null, depth: 1, text: 'dos', position: 6 },
    ]);
  });

  it('nests under an existing parent and returns [] on null insert data', async () => {
    db.current.queue('frog_steps', { data: [stepRow('a', null, 1, 0)] }, { data: null });
    expect(await addFrogSteps({ ...base, parentId: 'a', texts: ['x'] })).toEqual([]);
    expect((callsFor('frog_steps', 'insert')[0][0] as Array<{ depth: number }>)[0].depth).toBe(2);
  });

  it('rejects missing parents, depth overflow and too many steps', async () => {
    db.current.queue('frog_steps', { data: [] });
    expect(await addFrogSteps({ ...base, parentId: 'zzz' })).toBe('parent_not_found');
    db.current.queue('frog_steps', { data: [stepRow('deep', null, 3, 0)] });
    expect(await addFrogSteps({ ...base, parentId: 'deep' })).toBe('too_deep');
    db.current.queue('frog_steps', { data: Array.from({ length: MAX_FROG_STEPS - 1 }, (_, i) => stepRow(`s${i}`, null, 1, i)) });
    expect(await addFrogSteps(base)).toBe('too_many');
  });

  it('throws when the insert fails', async () => {
    db.current.queue('frog_steps', { data: [] }, DB_ERROR);
    await expect(addFrogSteps(base)).rejects.toThrow();
  });
});

describe('step updates', () => {
  it('sets done_at when completing and clears it when undoing', async () => {
    db.current.queue('frog_steps', { data: stepRow('a', null, 1, 0) }, { data: null });
    expect(await updateFrogStep({ userId: USER, frogId: 'f1', stepId: 'a', done: true })).toMatchObject({ id: 'a' });
    expect(callsFor('frog_steps', 'update')[0][0]).toEqual({ done: true, done_at: expect.any(String) });
    expect(await updateFrogStep({ userId: USER, frogId: 'f1', stepId: 'a', done: false, text: 'z' })).toBeNull();
    expect(callsFor('frog_steps', 'update')[1][0]).toEqual({ text: 'z', done: false, done_at: null });
  });

  it('only updates text when done is absent and throws on error', async () => {
    db.current.queue('frog_steps', { data: null }, DB_ERROR);
    await updateFrogStep({ userId: USER, frogId: 'f1', stepId: 'a', text: 'solo' });
    expect(callsFor('frog_steps', 'update')[0][0]).toEqual({ text: 'solo' });
    await expect(updateFrogStep({ userId: USER, frogId: 'f1', stepId: 'a' })).rejects.toThrow();
  });

  it('reports whether a step was deleted', async () => {
    db.current.queue('frog_steps', { data: [{ id: 'a' }] }, { data: [] }, DB_ERROR);
    expect(await deleteFrogStep(USER, 'f1', 'a')).toBe(true);
    expect(await deleteFrogStep(USER, 'f1', 'a')).toBe(false);
    await expect(deleteFrogStep(USER, 'f1', 'a')).rejects.toThrow();
  });
});

describe('history and ranges', () => {
  it('lists history before a date', async () => {
    db.current.queue('frogs', { data: [frogRow] }, { data: null }, DB_ERROR);
    expect(await listFrogHistory({ userId: USER, before: '2026-10-20', limit: 5 })).toHaveLength(1);
    expect(callsFor('frogs', 'lt')[0]).toEqual(['frog_date', '2026-10-20']);
    expect(await listFrogHistory({ userId: USER, before: '2026-10-20', limit: 5 })).toEqual([]);
    await expect(listFrogHistory({ userId: USER, before: '2026-10-20', limit: 5 })).rejects.toThrow();
  });

  it('lists frogs in a range', async () => {
    db.current.queue('frogs', { data: [frogRow] }, { data: null }, DB_ERROR);
    expect(await listFrogsInRange(USER, 'a', 'b')).toHaveLength(1);
    expect(await listFrogsInRange(USER, 'a', 'b')).toEqual([]);
    await expect(listFrogsInRange(USER, 'a', 'b')).rejects.toThrow();
  });
});

describe('settings and nudges', () => {
  const settings = { user_id: USER, nudge_enabled: true, nudge_time: '08:00', last_nudged_on: null };

  it('reads and saves settings', async () => {
    db.current.queue('frog_settings', { data: settings }, { data: null }, DB_ERROR);
    expect(await getFrogSettings(USER)).toEqual(settings);
    expect(await getFrogSettings(USER)).toBeNull();
    await expect(getFrogSettings(USER)).rejects.toThrow();

    db.current.queue('frog_settings', { data: null }, DB_ERROR);
    await saveFrogSettings(USER, true, '08:00');
    expect(callsFor('frog_settings', 'upsert')[0][0]).toMatchObject({ user_id: USER, nudge_enabled: true, nudge_time: '08:00' });
    await expect(saveFrogSettings(USER, false, '08:00')).rejects.toThrow();
  });

  it('lists enabled settings', async () => {
    db.current.queue('frog_settings', { data: [settings] }, { data: null }, DB_ERROR);
    expect(await listEnabledNudgeSettings()).toHaveLength(1);
    expect(await listEnabledNudgeSettings()).toEqual([]);
    await expect(listEnabledNudgeSettings()).rejects.toThrow();
  });

  it('claims with compare-and-swap on the previous value', async () => {
    db.current.queue('frog_settings', { data: [{ user_id: USER }] }, { data: [] }, DB_ERROR);
    expect(await claimNudge(USER, '2026-10-20', null)).toBe(true);
    expect(callsFor('frog_settings', 'is')[0]).toEqual(['last_nudged_on', null]);
    expect(await claimNudge(USER, '2026-10-20', '2026-10-19')).toBe(false);
    expect(callsFor('frog_settings', 'eq')).toContainEqual(['last_nudged_on', '2026-10-19']);
    await expect(claimNudge(USER, '2026-10-20', null)).rejects.toThrow();
  });

  it('releases a claim', async () => {
    db.current.queue('frog_settings', { data: null }, DB_ERROR);
    await releaseNudge(USER, null);
    expect(callsFor('frog_settings', 'update')[0][0]).toEqual({ last_nudged_on: null });
    await expect(releaseNudge(USER, null)).rejects.toThrow();
  });

  it('maps frogs per user for a date', async () => {
    expect((await getFrogsForUsersOnDate([], '2026-10-20')).size).toBe(0);
    db.current.queue('frogs', { data: [frogRow] }, { data: null }, DB_ERROR);
    expect((await getFrogsForUsersOnDate([USER], '2026-10-20')).get(USER)).toEqual(frogRow);
    expect((await getFrogsForUsersOnDate([USER], '2026-10-20')).size).toBe(0);
    await expect(getFrogsForUsersOnDate([USER], '2026-10-20')).rejects.toThrow();
  });
});

describe('shares', () => {
  it('finds the share as owner or partner', async () => {
    db.current.queue('frog_shares', { data: share }, { data: null });
    expect(await getShareForUser('u1')).toEqual(share);
    db.current.queue('frog_shares', { data: null }, { data: share });
    expect(await getShareForUser('u2')).toEqual(share);
    db.current.queue('frog_shares', { data: null }, { data: null });
    expect(await getShareForUser('u3')).toBeNull();
  });

  it('throws on either share lookup error', async () => {
    db.current.queue('frog_shares', DB_ERROR, { data: null });
    await expect(getShareForUser('u1')).rejects.toThrow();
    db.current.queue('frog_shares', { data: null }, DB_ERROR);
    await expect(getShareForUser('u1')).rejects.toThrow();
  });

  it('checks accepted habit partnership in both directions', async () => {
    db.current.queue('habit_links', { data: [{ id: 'l1' }] }, { data: [] }, DB_ERROR);
    expect(await areHabitPartners('u1', 'u2')).toBe(true);
    expect(callsFor('habit_links', 'in')[0]).toEqual(['requester_id', ['u1', 'u2']]);
    expect(await areHabitPartners('u1', 'u2')).toBe(false);
    await expect(areHabitPartners('u1', 'u2')).rejects.toThrow();
  });

  it('resolves user display names with fallbacks', async () => {
    expect(await getPartnerSummaries([])).toEqual([]);
    db.current.queue('users', { data: [{ id: 'a', name: 'Ana', alias: 'BSY1' }, { id: 'b', name: null, alias: 'BSY2' }, { id: 'c', name: null, alias: null }] });
    const names = await getPartnerSummaries(['a', 'b', 'c', 'd']);
    expect(names.map((n) => n.name)).toEqual(['Ana', 'BSY2', 'Tu partner', 'Tu partner']);
    db.current.queue('users', { data: null });
    expect((await getPartnerSummaries(['a']))[0].name).toBe('Tu partner');
    db.current.queue('users', DB_ERROR);
    await expect(getPartnerSummaries(['a'])).rejects.toThrow();
  });

  it('lists unique habit partners from both link directions', async () => {
    db.current.queue('habit_links', { data: [{ requester_id: 'u1', responder_id: 'u2' }] }, { data: [{ requester_id: 'u3', responder_id: 'u1' }, { requester_id: 'u2', responder_id: 'u1' }] });
    db.current.queue('users', { data: [{ id: 'u2', name: 'Bea', alias: null }] });
    expect(await listHabitPartners('u1')).toEqual([{ id: 'u2', name: 'Bea' }, { id: 'u3', name: 'Tu partner' }]);
  });

  it('handles empty partner lists and errors', async () => {
    db.current.queue('habit_links', { data: null }, { data: null });
    expect(await listHabitPartners('u1')).toEqual([]);
    db.current.queue('habit_links', DB_ERROR, { data: null });
    await expect(listHabitPartners('u1')).rejects.toThrow();
    db.current.queue('habit_links', { data: null }, DB_ERROR);
    await expect(listHabitPartners('u1')).rejects.toThrow();
  });

  it('creates, updates and deletes shares', async () => {
    db.current.queue('frog_shares', { data: share }, { error: { code: '23505', message: 'dup' } }, DB_ERROR);
    expect(await createShare('u1', 'u2')).toEqual(share);
    expect(await createShare('u1', 'u2')).toBe('exists');
    await expect(createShare('u1', 'u2')).rejects.toThrow();

    db.current.queue('frog_shares', { data: { ...share, status: 'accepted' } }, DB_ERROR);
    expect((await updateShare('s1', { status: 'accepted' })).status).toBe('accepted');
    await expect(updateShare('s1', {})).rejects.toThrow();

    db.current.queue('frog_shares', { data: null }, DB_ERROR);
    await deleteShare('s1');
    await expect(deleteShare('s1')).rejects.toThrow();
  });
});
