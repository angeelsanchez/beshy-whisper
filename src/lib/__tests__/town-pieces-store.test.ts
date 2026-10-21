import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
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
  },
}));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ TownStoreError: class TownStoreError extends Error {} }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import { DEFAULT_TOWN_SETTINGS, EMPTY_TOWN_INPUTS, TOWN_KINDS, deriveTown, type TownView } from '@/lib/town';
import { PIECES_SCAN_LIMIT, listDistrictPieces } from '@/lib/town-pieces-store';

const OWNER = 'owner-1';

function town(plan: 'free' | 'pro'): TownView {
  return deriveTown({
    inputs: EMPTY_TOWN_INPUTS,
    settings: { ...DEFAULT_TOWN_SETTINGS, baseDistrict: 'lectura' },
    plan,
    now: new Date('2026-10-21T10:00:00Z'),
  });
}

function sessionRow(id: string, kind: string, status = 'finished') {
  return {
    id, kind, status, planned_minutes: 25, valid_minutes: status === 'finished' ? 30 : 0,
    started_at: '2026-10-20T09:00:00Z', ended_at: '2026-10-20T09:12:00Z', paused_ms: 0,
  };
}

function callsFor(method: string): unknown[][] {
  return mocks.db.current.calls.filter((c) => c.table === 'focus_sessions' && c.method === method).map((c) => c.args);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.db.current = createSupabaseChainMock();
});

describe('listDistrictPieces', () => {
  it('reads one district for the owner, filtered by owner and closed status, with plaques marked', async () => {
    mocks.db.current.queue(
      'focus_sessions',
      { data: [sessionRow('a', 'lectura'), sessionRow('b', 'lectura', 'abandoned')], count: 2, error: null },
      { data: [{ id: 'a', note: 'Capítulo 3' }, { id: 'b', note: '   ' }, { id: 'b', note: null }], error: null },
    );
    const districts = await listDistrictPieces({ ownerId: OWNER, town: town('pro'), district: 'lectura', audience: 'owner' });
    expect(districts).toHaveLength(1);
    expect(districts[0]).toMatchObject({ kind: 'lectura', lock: null, total: 2, older: 0 });
    expect(districts[0].pieces.map((p) => [p.id, p.size, p.status, p.minutes, p.hasNote])).toEqual([
      ['a', 'M', 'finished', 30, true],
      ['b', 'XS', 'abandoned', 12, false],
    ]);
    expect(callsFor('eq')).toEqual(expect.arrayContaining([['user_id', OWNER], ['kind', 'lectura']]));
    expect(callsFor('in')).toEqual([['status', ['finished', 'abandoned']], ['id', ['a', 'b']]]);
    expect(callsFor('limit')).toEqual([[PIECES_SCAN_LIMIT]]);
    expect(callsFor('not')).toEqual([['note', 'is', null]]);
  });

  it('reads every district, counts unscanned rows and skips the plaque query without pieces', async () => {
    mocks.db.current.queue('focus_sessions', { data: [sessionRow('a', 'lectura')], count: 4, error: null });
    for (let i = 1; i < TOWN_KINDS.length; i += 1) mocks.db.current.queue('focus_sessions', { data: null, count: null, error: null });
    mocks.db.current.queue('focus_sessions', { data: null, error: null });
    const districts = await listDistrictPieces({ ownerId: OWNER, town: town('pro'), audience: 'owner' });
    expect(districts.map((d) => d.kind)).toEqual([...TOWN_KINDS]);
    expect(districts[0]).toMatchObject({ total: 4, older: 3 });
    expect(districts[1]).toMatchObject({ total: 0, pieces: [] });
  });

  it('does not query plaques when there are no pieces at all', async () => {
    mocks.db.current.queue('focus_sessions', { data: [], count: 0, error: null });
    await listDistrictPieces({ ownerId: OWNER, town: town('pro'), district: 'estudio', audience: 'owner' });
    expect(callsFor('select')).toHaveLength(1);
  });

  it('tells a Base owner how many pieces a hidden district keeps', async () => {
    mocks.db.current.queue('focus_sessions', { data: [sessionRow('e', 'estudio')], count: 1, error: null });
    const [district] = await listDistrictPieces({ ownerId: OWNER, town: town('free'), district: 'estudio', audience: 'owner' });
    expect(district).toEqual({ kind: 'estudio', lock: 'plus', total: 1, pieces: [], older: 0 });
  });

  it('gives visitors only visible districts, without minutes or plaques, and never reads notes', async () => {
    mocks.db.current.queue('focus_sessions', { data: [sessionRow('a', 'lectura')], count: 1, error: null });
    const districts = await listDistrictPieces({ ownerId: OWNER, town: town('free'), audience: 'visitor' });
    expect(districts).toHaveLength(1);
    expect(districts[0].pieces[0]).toEqual({ id: 'a', kind: 'lectura', size: 'M', status: 'finished', date: '2026-10-20' });
    expect(callsFor('select')).toHaveLength(1);
    expect(callsFor('eq')).toEqual(expect.arrayContaining([['user_id', OWNER], ['kind', 'lectura']]));
  });

  it('treats a district the town does not list as visible', async () => {
    mocks.db.current.queue('focus_sessions', { data: [], count: 0, error: null });
    const [district] = await listDistrictPieces({ ownerId: OWNER, town: { ...town('free'), districts: [] }, district: 'estudio', audience: 'visitor' });
    expect(district).toMatchObject({ kind: 'estudio', lock: null });
  });

  it('throws a store error without leaking the detail on DB failures', async () => {
    mocks.db.current.queue('focus_sessions', { data: null, error: { message: 'secret' } });
    await expect(listDistrictPieces({ ownerId: OWNER, town: town('pro'), district: 'lectura', audience: 'owner' })).rejects.toThrow('list sessions');
    expect(mocks.logger.error).toHaveBeenCalledWith('Town pieces: list sessions', { detail: 'secret' });

    mocks.db.current.queue('focus_sessions', { data: [sessionRow('a', 'lectura')], count: 1, error: null }, { data: null, error: { message: 'x' } });
    await expect(listDistrictPieces({ ownerId: OWNER, town: town('pro'), district: 'lectura', audience: 'owner' })).rejects.toThrow('list notes');
  });
});
