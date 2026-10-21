import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  rpc: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  areMutualFollows: vi.fn(),
  isBlockedBetween: vi.fn(),
  getHiddenUserIds: vi.fn(),
  getActivePlan: vi.fn(),
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const builder = mocks.db.current.from(table);
      builder.not = vi.fn((...args: unknown[]) => {
        mocks.db.current.calls.push({ table, method: 'not', args });
        return builder;
      });
      return builder;
    },
    rpc: mocks.rpc,
  },
}));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/mutual-follow', () => ({ areMutualFollows: mocks.areMutualFollows }));
vi.mock('@/lib/user-safety', () => ({ isBlockedBetween: mocks.isBlockedBetween, getHiddenUserIds: mocks.getHiddenUserIds }));
vi.mock('@/lib/entitlements', () => ({ getActivePlan: mocks.getActivePlan }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import { DEFAULT_TOWN_SETTINGS } from '@/lib/town';
import {
  TownStoreError,
  checkVisitAccess,
  createVisitNote,
  deleteOwnerNote,
  getOwnFinishedSession,
  getTownInputs,
  getTownSettings,
  getTownView,
  hasNoteToday,
  listOwnerNotes,
  listPlaques,
  mapSettingsRow,
  saveTownSettings,
} from '@/lib/town-store';

const OWNER = 'owner-1';
const VIEWER = 'viewer-1';
const NOW = new Date('2026-10-21T10:00:00Z');
const DB_ERROR = { error: { message: 'boom' } };
const settingsRow = {
  user_id: OWNER,
  name: 'Villa',
  paper_mode: false,
  rest_weekday: 0,
  visits_enabled: true,
  base_district: 'estudio',
  base_district_changed_at: '2026-10-01T00:00:00Z',
  layout: { faro: 8, bad: 1 },
};

function callsFor(table: string, method: string): unknown[][] {
  return mocks.db.current.calls.filter((c) => c.table === table && c.method === method).map((c) => c.args);
}

function mockRpc(totals: unknown, days: unknown, error: unknown = null): void {
  mocks.rpc.mockImplementation((name: string) =>
    Promise.resolve(name === 'town_focus_totals' ? { data: totals, error } : { data: days, error }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.db.current = createSupabaseChainMock();
  mocks.getHiddenUserIds.mockResolvedValue(new Set());
  mocks.getActivePlan.mockResolvedValue('pro');
});

describe('getTownInputs', () => {
  it('aggregates focus totals, focus days, eaten frogs and habit logs', async () => {
    mockRpc(
      [
        { kind: 'lectura', minutes: '90', last_closed_status: 'finished' },
        { kind: 'trabajo', minutes: 15, last_closed_status: 'abandoned' },
        { kind: 'otro', minutes: 'x', last_closed_status: 'running' },
        { kind: 'hack', minutes: 999, last_closed_status: 'finished' },
      ],
      '12',
    );
    mocks.db.current.queue('frogs', { count: 4 });
    mocks.db.current.queue('habit_logs', { count: null });
    const inputs = await getTownInputs(OWNER);
    expect(inputs).toEqual({
      minutesByKind: { lectura: 90, estudio: 0, trabajo: 15, creacion: 0, otro: 0 },
      lastStatusByKind: { lectura: 'finished', trabajo: 'abandoned' },
      focusDays: 12,
      frogsEaten: 4,
      habitCompletions: 0,
    });
    expect(mocks.rpc).toHaveBeenCalledWith('town_focus_totals', { p_user_id: OWNER });
    expect(callsFor('frogs', 'eq')).toEqual([['user_id', OWNER], ['status', 'done']]);
    expect(callsFor('habit_logs', 'eq')).toEqual([['user_id', OWNER]]);
  });

  it('treats empty RPC data as zero', async () => {
    mockRpc(null, null);
    const inputs = await getTownInputs(OWNER);
    expect(inputs.focusDays).toBe(0);
    expect(inputs.minutesByKind.lectura).toBe(0);
  });

  it('throws a TownStoreError on RPC or count errors', async () => {
    mockRpc(null, null, { message: 'rpc down' });
    await expect(getTownInputs(OWNER)).rejects.toBeInstanceOf(TownStoreError);
    mocks.rpc.mockImplementation((name: string) => Promise.resolve(name === 'town_focus_totals' ? { data: [], error: null } : { data: null, error: { message: 'x' } }));
    await expect(getTownInputs(OWNER)).rejects.toBeInstanceOf(TownStoreError);
    mockRpc([], 0);
    mocks.db.current.queue('frogs', DB_ERROR);
    await expect(getTownInputs(OWNER)).rejects.toBeInstanceOf(TownStoreError);
    expect(mocks.logger.error).toHaveBeenCalled();
  });
});

describe('settings', () => {
  it('maps rows defensively and defaults when missing', async () => {
    expect(mapSettingsRow(null)).toBe(DEFAULT_TOWN_SETTINGS);
    expect(mapSettingsRow({ ...settingsRow, base_district: 'magia' }).baseDistrict).toBeNull();
    mocks.db.current.queue('town_settings', { data: settingsRow }, { data: null });
    expect(await getTownSettings(OWNER)).toEqual({
      name: 'Villa',
      paperMode: false,
      restWeekday: 0,
      visitsEnabled: true,
      baseDistrict: 'estudio',
      baseDistrictChangedAt: '2026-10-01T00:00:00Z',
      layout: { faro: 8 },
    });
    expect(await getTownSettings(OWNER)).toBe(DEFAULT_TOWN_SETTINGS);
    mocks.db.current.queue('town_settings', DB_ERROR);
    await expect(getTownSettings(OWNER)).rejects.toBeInstanceOf(TownStoreError);
  });

  it('seeds a missing row with visits closed, then upserts only provided columns', async () => {
    mocks.db.current.queue('town_settings', { data: null }, { data: settingsRow });
    const saved = await saveTownSettings(OWNER, { paperMode: true, name: null, layout: { faro: 8 }, restWeekday: undefined }, NOW);
    expect(saved.name).toBe('Villa');
    const upserts = callsFor('town_settings', 'upsert') as [Record<string, unknown>, unknown][];
    expect(upserts[0]).toEqual([
      { user_id: OWNER, visits_enabled: false, updated_at: NOW.toISOString() },
      { onConflict: 'user_id', ignoreDuplicates: true },
    ]);
    expect(upserts[1]).toEqual([
      { user_id: OWNER, updated_at: NOW.toISOString(), paper_mode: true, name: null, layout: { faro: 8 } },
      { onConflict: 'user_id' },
    ]);
    mocks.db.current.queue('town_settings', DB_ERROR);
    await expect(saveTownSettings(OWNER, {}, NOW)).rejects.toBeInstanceOf(TownStoreError);
    mocks.db.current.queue('town_settings', { data: null }, DB_ERROR);
    await expect(saveTownSettings(OWNER, {}, NOW)).rejects.toBeInstanceOf(TownStoreError);
  });

  it('does not seed when the visits toggle itself is being saved', async () => {
    mocks.db.current.queue('town_settings', { data: { ...settingsRow, visits_enabled: true } });
    const saved = await saveTownSettings(OWNER, { visitsEnabled: true }, NOW);
    expect(saved.visitsEnabled).toBe(true);
    const upserts = callsFor('town_settings', 'upsert') as [Record<string, unknown>, unknown][];
    expect(upserts).toHaveLength(1);
    expect(upserts[0][0]).toEqual({ user_id: OWNER, updated_at: NOW.toISOString(), visits_enabled: true });
  });

  it('keeps visits closed by default when there is no settings row', () => {
    expect(DEFAULT_TOWN_SETTINGS.visitsEnabled).toBe(false);
    expect(mapSettingsRow(null).visitsEnabled).toBe(false);
    expect(mapSettingsRow({ ...settingsRow, visits_enabled: true }).visitsEnabled).toBe(true);
  });
});

describe('getTownView', () => {
  it('derives the town from inputs, settings and plan', async () => {
    mockRpc([{ kind: 'lectura', minutes: 120, last_closed_status: 'finished' }], 2);
    mocks.db.current.queue('town_settings', { data: settingsRow });
    const town = await getTownView(OWNER, NOW);
    expect(town.plan).toBe('pro');
    expect(town.districts[0].level).toBe(1);
    expect(town.name).toBe('Villa');
  });

  it('reuses settings when provided', async () => {
    mockRpc([], 0);
    mocks.getActivePlan.mockResolvedValue('free');
    const town = await getTownView(OWNER, NOW, { ...DEFAULT_TOWN_SETTINGS, name: 'Dada' });
    expect(town.name).toBe('Dada');
    expect(callsFor('town_settings', 'select')).toEqual([]);
  });
});

describe('plaques', () => {
  it('lists own finished notes for a kind, newest first, skipping blanks', async () => {
    mocks.db.current.queue('focus_sessions', {
      data: [
        { id: 's2', note: '  Capítulo 3 ', valid_minutes: 50, started_at: '2026-10-20T10:00:00Z' },
        { id: 's1', note: '   ', valid_minutes: 25, started_at: '2026-10-19T10:00:00Z' },
        { id: 's0', note: null, valid_minutes: 25, started_at: '2026-10-18T10:00:00Z' },
      ],
    });
    expect(await listPlaques(OWNER, 'lectura')).toEqual([{ id: 's2', note: 'Capítulo 3', minutes: 50, date: '2026-10-20T10:00:00Z' }]);
    expect(callsFor('focus_sessions', 'eq')).toEqual([['user_id', OWNER], ['kind', 'lectura'], ['status', 'finished']]);
    expect(callsFor('focus_sessions', 'not')).toEqual([['note', 'is', null]]);
    expect(callsFor('focus_sessions', 'order')).toEqual([['started_at', { ascending: false }]]);
    mocks.db.current.queue('focus_sessions', { data: null });
    expect(await listPlaques(OWNER, 'lectura')).toEqual([]);
    mocks.db.current.queue('focus_sessions', DB_ERROR);
    await expect(listPlaques(OWNER, 'lectura')).rejects.toBeInstanceOf(TownStoreError);
  });

  it('returns only own finished sessions for growth', async () => {
    mocks.db.current.queue(
      'focus_sessions',
      { data: { kind: 'estudio', valid_minutes: 25, status: 'finished' } },
      { data: { kind: 'estudio', valid_minutes: 25, status: 'abandoned' } },
      { data: null },
      { data: { kind: 'hack', valid_minutes: 25, status: 'finished' } },
      { data: { kind: 'otro', valid_minutes: null, status: 'finished' } },
    );
    expect(await getOwnFinishedSession(OWNER, 's1')).toEqual({ kind: 'estudio', validMinutes: 25 });
    expect(callsFor('focus_sessions', 'eq').slice(0, 2)).toEqual([['id', 's1'], ['user_id', OWNER]]);
    expect(await getOwnFinishedSession(OWNER, 's1')).toBeNull();
    expect(await getOwnFinishedSession(OWNER, 's1')).toBeNull();
    expect(await getOwnFinishedSession(OWNER, 's1')).toBeNull();
    expect(await getOwnFinishedSession(OWNER, 's1')).toEqual({ kind: 'otro', validMinutes: 0 });
    mocks.db.current.queue('focus_sessions', DB_ERROR);
    await expect(getOwnFinishedSession(OWNER, 's1')).rejects.toBeInstanceOf(TownStoreError);
  });
});

describe('checkVisitAccess', () => {
  beforeEach(() => {
    mocks.isBlockedBetween.mockResolvedValue(false);
    mocks.areMutualFollows.mockResolvedValue(true);
  });

  it('refuses self visits without touching the DB', async () => {
    expect(await checkVisitAccess(OWNER, OWNER)).toEqual({ ok: false, reason: 'self' });
    expect(mocks.areMutualFollows).not.toHaveBeenCalled();
  });

  it('answers not_found for missing owners and for blocks either way', async () => {
    mocks.db.current.queue('users', { data: null });
    expect(await checkVisitAccess(VIEWER, OWNER)).toEqual({ ok: false, reason: 'not_found' });
    mocks.db.current.queue('users', { data: { id: OWNER, alias: 'ana', name: null } });
    mocks.isBlockedBetween.mockResolvedValue(true);
    expect(await checkVisitAccess(VIEWER, OWNER)).toEqual({ ok: false, reason: 'not_found' });
    expect(mocks.isBlockedBetween).toHaveBeenCalledWith(VIEWER, OWNER);
  });

  it('requires mutual follow', async () => {
    mocks.db.current.queue('users', { data: { id: OWNER, alias: 'ana', name: null } });
    mocks.areMutualFollows.mockResolvedValue(false);
    expect(await checkVisitAccess(VIEWER, OWNER)).toEqual({ ok: false, reason: 'not_mutual' });
  });

  it('respects closed visits and paper mode', async () => {
    mocks.db.current.queue('users', { data: { id: OWNER, alias: null, name: 'Ana' } }, { data: { id: OWNER, alias: null, name: null } });
    mocks.db.current.queue('town_settings', { data: { ...settingsRow, visits_enabled: false } }, { data: { ...settingsRow, paper_mode: true } });
    expect(await checkVisitAccess(VIEWER, OWNER)).toEqual({ ok: false, reason: 'closed' });
    expect(await checkVisitAccess(VIEWER, OWNER)).toEqual({ ok: false, reason: 'closed' });
  });

  it('keeps a town without settings closed to visits (privacy by default)', async () => {
    mocks.db.current.queue('users', { data: { id: OWNER, alias: 'BSY046', name: 'Bruno' } });
    expect(await checkVisitAccess(VIEWER, OWNER)).toEqual({ ok: false, reason: 'closed' });
  });

  it('allows a mutual friend once visits are open, naming the owner as in the profile', async () => {
    const open = { ...settingsRow, visits_enabled: true };
    mocks.db.current.queue(
      'users',
      { data: { id: OWNER, alias: 'BSY046', name: 'Bruno' } },
      { data: { id: OWNER, alias: 'BSY046', name: '  ' } },
      { data: { id: OWNER, alias: null, name: null } },
    );
    mocks.db.current.queue('town_settings', { data: open }, { data: open }, { data: open });
    const access = await checkVisitAccess(VIEWER, OWNER);
    expect(access).toEqual({ ok: true, ownerName: 'Bruno', settings: mapSettingsRow(open) });
    expect(await checkVisitAccess(VIEWER, OWNER)).toMatchObject({ ok: true, ownerName: 'BSY046' });
    expect(await checkVisitAccess(VIEWER, OWNER)).toMatchObject({ ok: true, ownerName: 'Usuario' });
  });

  it('throws on DB errors reading the owner', async () => {
    mocks.db.current.queue('users', DB_ERROR);
    await expect(checkVisitAccess(VIEWER, OWNER)).rejects.toBeInstanceOf(TownStoreError);
  });
});

describe('visit notes', () => {
  it('checks today’s note per owner, author and date', async () => {
    mocks.db.current.queue('town_visit_notes', { data: { id: 'n1' } }, { data: null }, DB_ERROR);
    expect(await hasNoteToday(OWNER, VIEWER, '2026-10-21')).toBe(true);
    expect(callsFor('town_visit_notes', 'eq')).toEqual([['owner_id', OWNER], ['author_id', VIEWER], ['note_date', '2026-10-21']]);
    expect(await hasNoteToday(OWNER, VIEWER, '2026-10-21')).toBe(false);
    await expect(hasNoteToday(OWNER, VIEWER, '2026-10-21')).rejects.toBeInstanceOf(TownStoreError);
  });

  it('creates a note and maps the one-per-day conflict', async () => {
    mocks.db.current.queue('town_visit_notes', { data: { id: 'n1' } }, { error: { message: 'dup', code: '23505' } }, DB_ERROR);
    const input = { ownerId: OWNER, authorId: VIEWER, body: 'Qué bonita biblioteca', date: '2026-10-21' };
    expect(await createVisitNote(input)).toEqual({ id: 'n1' });
    expect(callsFor('town_visit_notes', 'insert')[0]).toEqual([{ owner_id: OWNER, author_id: VIEWER, body: 'Qué bonita biblioteca', note_date: '2026-10-21' }]);
    expect(await createVisitNote(input)).toBe('exists');
    await expect(createVisitNote(input)).rejects.toBeInstanceOf(TownStoreError);
  });

  it('lists the owner’s mailbox without blocked authors and with display names', async () => {
    mocks.getHiddenUserIds.mockResolvedValue(new Set(['blocked']));
    mocks.db.current.queue('town_visit_notes', {
      data: [
        { id: 'n2', author_id: 'a1', body: 'Hola', note_date: '2026-10-21', created_at: '2026-10-21T09:00:00Z' },
        { id: 'n1', author_id: 'blocked', body: 'No', note_date: '2026-10-20', created_at: '2026-10-20T09:00:00Z' },
        { id: 'n0', author_id: 'gone', body: 'Adiós', note_date: '2026-10-19', created_at: '2026-10-19T09:00:00Z' },
      ],
    });
    mocks.db.current.queue('users', { data: [{ id: 'a1', alias: 'BSY047', name: 'Ana' }, { id: 'x', alias: null, name: null }] });
    const notes = await listOwnerNotes(OWNER);
    expect(notes.map((n) => [n.id, n.author.name])).toEqual([['n2', 'Ana'], ['n0', 'Usuario']]);
    expect(callsFor('town_visit_notes', 'eq')).toEqual([['owner_id', OWNER]]);
    expect(mocks.getHiddenUserIds).toHaveBeenCalledWith(OWNER);
  });

  it('handles an empty mailbox and DB errors', async () => {
    mocks.db.current.queue('town_visit_notes', { data: null });
    expect(await listOwnerNotes(OWNER)).toEqual([]);
    expect(callsFor('users', 'select')).toEqual([]);
    mocks.db.current.queue('town_visit_notes', DB_ERROR);
    await expect(listOwnerNotes(OWNER)).rejects.toBeInstanceOf(TownStoreError);
    mocks.db.current.queue('town_visit_notes', { data: [{ id: 'n', author_id: 'a', body: 'b', note_date: 'd', created_at: 'c' }] });
    mocks.db.current.queue('users', DB_ERROR);
    await expect(listOwnerNotes(OWNER)).rejects.toBeInstanceOf(TownStoreError);
    mocks.db.current.queue('town_visit_notes', { data: [{ id: 'n', author_id: 'a', body: 'b', note_date: 'd', created_at: 'c' }] });
    mocks.db.current.queue('users', { data: null });
    expect((await listOwnerNotes(OWNER))[0].author.name).toBe('Usuario');
  });

  it('deletes only notes in the owner’s own mailbox', async () => {
    mocks.db.current.queue('town_visit_notes', { data: null });
    expect(await deleteOwnerNote(OWNER, 'n1')).toBe('not_found');
    mocks.db.current.queue('town_visit_notes', { data: { id: 'n1', owner_id: 'someone-else' } });
    expect(await deleteOwnerNote(OWNER, 'n1')).toBe('forbidden');
    mocks.db.current.queue('town_visit_notes', { data: { id: 'n1', owner_id: OWNER } }, { data: null });
    expect(await deleteOwnerNote(OWNER, 'n1')).toBe('deleted');
    expect(callsFor('town_visit_notes', 'delete')).toHaveLength(1);
    expect(callsFor('town_visit_notes', 'eq').slice(-2)).toEqual([['id', 'n1'], ['owner_id', OWNER]]);
    mocks.db.current.queue('town_visit_notes', DB_ERROR);
    await expect(deleteOwnerNote(OWNER, 'n1')).rejects.toBeInstanceOf(TownStoreError);
    mocks.db.current.queue('town_visit_notes', { data: { id: 'n1', owner_id: OWNER } }, DB_ERROR);
    await expect(deleteOwnerNote(OWNER, 'n1')).rejects.toBeInstanceOf(TownStoreError);
  });
});
