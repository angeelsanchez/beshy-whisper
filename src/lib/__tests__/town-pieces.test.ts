import { describe, it, expect } from 'vitest';
import {
  BUILDING_SLOTS,
  DEFAULT_LAYOUT,
  DISTRICT_BUILDING_IDS,
  HABIT_DETAILS,
  MAILBOX_SPOT,
  PIECE_DECOR_CLEARANCE,
  PIECES_SHOWN_PER_DISTRICT,
  ROAD_INDEX,
  TREE_SPOTS,
  type BuildingId,
  type GridPoint,
} from '@/data/town-buildings';
import {
  FINAL_PIECE_PHASE,
  abandonedMinutes,
  allocatePlots,
  buildDistrictPieces,
  builtSentence,
  liveGrowth,
  liveMinutes,
  manzanaHouses,
  nextSizeLine,
  pieceFromRow,
  pieceLabel,
  pieceName,
  pieceNameWithArticle,
  piecePhaseIndex,
  piecePlots,
  pieceSeed,
  pieceSizeForMinutes,
  pieceTypeFor,
  piecesQuerySchema,
  placePieces,
  scaffoldSentence,
  storedPiecePhase,
  targetLine,
  toVisitorPieces,
  withNotes,
  type PieceSourceRow,
  type TownPiece,
} from '@/lib/town-pieces';

const MIN = 60_000;
const START = '2026-10-21T09:00:00.000Z';

function row(overrides: Partial<PieceSourceRow> = {}): PieceSourceRow {
  return {
    id: 's1', kind: 'lectura', status: 'finished', planned_minutes: 25, valid_minutes: 25,
    started_at: START, ended_at: '2026-10-21T09:25:00.000Z', paused_ms: 0, ...overrides,
  };
}

function piece(i: number, overrides: Partial<TownPiece> = {}): TownPiece {
  return { id: `p-${i}`, kind: 'lectura', size: 'M', status: 'finished', date: new Date(Date.UTC(2026, 8, 1) + i * 86_400_000).toISOString(), minutes: 25, hasNote: false, ...overrides };
}

const key = (p: GridPoint): string => `${p.r.toFixed(3)},${p.c.toFixed(3)}`;

describe('piece size and phases', () => {
  it('maps minutes to sizes at the data-driven thresholds', () => {
    const cases: [number, string][] = [[-1, 'XS'], [0, 'XS'], [14, 'XS'], [15, 'S'], [24, 'S'], [25, 'M'], [49, 'M'], [50, 'L'], [89, 'L'], [90, 'XL'], [500, 'XL']];
    for (const [minutes, size] of cases) expect(pieceSizeForMinutes(minutes)).toBe(size);
  });

  it('maps minutes to building phases, complete at 25 min', () => {
    const cases: [number, number][] = [[0, 0], [4, 0], [5, 1], [9, 1], [10, 2], [14, 2], [15, 3], [24, 3], [25, 4], [200, 4]];
    for (const [minutes, phase] of cases) expect(piecePhaseIndex(minutes)).toBe(phase);
    expect(FINAL_PIECE_PHASE).toBe(4);
  });

  it('draws stored pieces complete, or as far as the scaffold got', () => {
    expect(storedPiecePhase({ status: 'finished', size: 'XS', minutes: 3 })).toBe(FINAL_PIECE_PHASE);
    expect(storedPiecePhase({ status: 'abandoned', size: 'XS', minutes: 12 })).toBe(2);
    expect(storedPiecePhase({ status: 'abandoned', size: 'S' })).toBe(3);
  });

  it('describes live growth: phase, size and the next size', () => {
    expect(liveGrowth(-3)).toMatchObject({ minutes: 0, size: 'XS', phase: 0, phaseName: 'Cimientos', next: { size: 'S', minutes: 15 } });
    expect(liveGrowth(7.9)).toMatchObject({ minutes: 7, phaseName: 'Muros' });
    expect(liveGrowth(25)).toMatchObject({ size: 'M', phaseName: 'Detalles', next: { size: 'L', minutes: 50 } });
    expect(liveGrowth(95)).toMatchObject({ size: 'XL', next: null });
  });

  it('caps live minutes by the planned time and what is left of the daily cap', () => {
    expect(liveMinutes({ activeMs: 61 * MIN, plannedMinutes: null, remainingTodayMinutes: null })).toBe(61);
    expect(liveMinutes({ activeMs: 31 * MIN, plannedMinutes: 25, remainingTodayMinutes: null })).toBe(25);
    expect(liveMinutes({ activeMs: 31 * MIN, plannedMinutes: null, remainingTodayMinutes: 10 })).toBe(10);
    expect(liveMinutes({ activeMs: -5, plannedMinutes: 25, remainingTodayMinutes: -2 })).toBe(0);
  });

  it('measures abandoned sessions by active time, without passing the plan or the daily cap', () => {
    expect(abandonedMinutes(12.5 * MIN, 25)).toBe(12);
    expect(abandonedMinutes(40 * MIN, 25)).toBe(25);
    expect(abandonedMinutes(500 * MIN, null)).toBe(240);
    expect(abandonedMinutes(-1, null)).toBe(0);
  });
});

describe('piece text', () => {
  it('names one piece type per district with the right gender and article', () => {
    expect(pieceTypeFor('estudio').name).toBe('aula');
    expect(pieceName('lectura', 'M')).toBe('casa de lectura mediana');
    expect(pieceName('creacion', 'S')).toBe('atelier pequeño');
    expect(pieceName('otro', 'XL')).toBe('quiosco enorme');
    expect(pieceNameWithArticle('estudio', 'M')).toBe('un aula mediana');
    expect(pieceNameWithArticle('trabajo', 'XS')).toBe('una caseta de herramientas diminuta');
  });

  it('builds the finish, scaffold and target sentences', () => {
    expect(builtSentence('lectura', 25)).toBe('Has construido una casa de lectura mediana (25 min)');
    expect(builtSentence('otro', 95)).toBe('Has construido un quiosco enorme (1 h 35 min)');
    expect(scaffoldSentence(12)).toBe('Queda un andamio de 12 min; nada se pierde.');
    expect(targetLine('lectura', 25)).toBe('Si llegas a 25 min: casa de lectura mediana');
    expect(nextSizeLine('lectura', liveGrowth(30))).toBe('A los 50 min: casa de lectura grande');
    expect(nextSizeLine('estudio', liveGrowth(120))).toBe('Ya es un aula enorme');
  });

  it('labels finished pieces and scaffolds', () => {
    expect(pieceLabel({ kind: 'lectura', size: 'L', status: 'finished' })).toBe('Casa de lectura grande');
    expect(pieceLabel({ kind: 'trabajo', size: 'S', status: 'abandoned' })).toBe('Andamio de una caseta de herramientas pequeña');
  });
});

describe('rows → pieces', () => {
  it('turns finished sessions into pieces sized by valid minutes', () => {
    expect(pieceFromRow(row())).toEqual({ id: 's1', kind: 'lectura', size: 'M', status: 'finished', date: START, minutes: 25, hasNote: false });
    expect(pieceFromRow(row({ valid_minutes: '52' }))?.size).toBe('L');
  });

  it('turns abandoned sessions into scaffolds of the active time reached', () => {
    const abandoned = pieceFromRow(row({ status: 'abandoned', valid_minutes: 0, ended_at: '2026-10-21T09:14:00.000Z', paused_ms: 2 * MIN, planned_minutes: null }));
    expect(abandoned).toMatchObject({ status: 'abandoned', minutes: 12, size: 'XS' });
    expect(pieceFromRow(row({ status: 'abandoned', ended_at: '2026-10-21T10:30:00.000Z', paused_ms: null, planned_minutes: 50 }))?.minutes).toBe(50);
  });

  it('leaves no piece for open, sub-minute, unknown or malformed sessions', () => {
    expect(pieceFromRow(row({ status: 'running' }))).toBeNull();
    expect(pieceFromRow(row({ valid_minutes: null }))).toBeNull();
    expect(pieceFromRow(row({ status: 'abandoned', ended_at: null }))).toBeNull();
    expect(pieceFromRow(row({ kind: 'otra-cosa' }))).toBeNull();
  });

  it('keeps the latest pieces and compacts the rest into the manzana', () => {
    const rows = Array.from({ length: 30 }, (_, i) => row({ id: `s${i}` }));
    const district = buildDistrictPieces({ kind: 'lectura', lock: null, rows: [...rows, row({ id: 'zero', valid_minutes: 0 })], unscanned: 5 });
    expect(district.pieces).toHaveLength(PIECES_SHOWN_PER_DISTRICT);
    expect(district.pieces[0].id).toBe('s0');
    expect(district).toMatchObject({ total: 35, older: 11 });
    expect(buildDistrictPieces({ kind: 'lectura', lock: null, rows: rows.slice(0, 3), unscanned: -4 })).toMatchObject({ total: 3, older: 0 });
  });

  it('counts but does not show pieces of a district the plan hides', () => {
    expect(buildDistrictPieces({ kind: 'estudio', lock: 'plus', rows: [row({ kind: 'estudio' })], unscanned: 0 })).toEqual({
      kind: 'estudio', lock: 'plus', total: 1, pieces: [], older: 0,
    });
  });

  it('marks plaques for the owner and strips minutes, plaques and hidden districts for visitors', () => {
    const districts = [
      buildDistrictPieces({ kind: 'lectura', lock: null, rows: [row({ id: 'a' }), row({ id: 'b' })], unscanned: 0 }),
      buildDistrictPieces({ kind: 'estudio', lock: 'plus', rows: [row({ kind: 'estudio' })], unscanned: 0 }),
    ];
    const owner = withNotes(districts, new Set(['b']));
    expect(owner[0].pieces.map((p) => p.hasNote)).toEqual([false, true]);
    const visitor = toVisitorPieces(owner);
    expect(visitor).toHaveLength(1);
    expect(visitor[0].pieces[1]).toEqual({ id: 'b', kind: 'lectura', size: 'M', status: 'finished', date: '2026-10-21' });
    const lateNight = toVisitorPieces([buildDistrictPieces({ kind: 'lectura', lock: null, rows: [row({ started_at: '2026-10-20T22:30:00.000Z' })], unscanned: 0 })]);
    expect(lateNight[0].pieces[0].date).toBe('2026-10-21');
  });

  it('grows the manzana in tiers', () => {
    expect([0, 1, 9, 10, 39, 40, 100, 900].map(manzanaHouses)).toEqual([0, 2, 2, 3, 3, 4, 5, 5]);
  });
});

describe('piece layout', () => {
  const DECOR: readonly GridPoint[] = [...TREE_SPOTS, ...HABIT_DETAILS.map((d) => d.spot), MAILBOX_SPOT];
  const onRoad = (p: GridPoint): boolean => Math.floor(p.r) === ROAD_INDEX || Math.floor(p.c) === ROAD_INDEX;

  it('gives every district its manzana plot plus one per shown piece, without sharing', () => {
    const plots = piecePlots(DEFAULT_LAYOUT);
    const all = DISTRICT_BUILDING_IDS.flatMap((id) => plots[id]);
    for (const id of DISTRICT_BUILDING_IDS) expect(plots[id]).toHaveLength(PIECES_SHOWN_PER_DISTRICT + 1);
    expect(new Set(all.map(key)).size).toBe(all.length);
    for (const p of all) expect(DECOR.every((d) => Math.hypot(d.r - p.r, d.c - p.c) >= PIECE_DECOR_CLEARANCE)).toBe(true);
  });

  it('keeps lot pieces off the streets and lines the crossroads district along the sidewalks', () => {
    const plots = piecePlots(DEFAULT_LAYOUT);
    expect(plots.plaza.every(onRoad)).toBe(true);
    expect(plots.plaza.some((p) => Math.floor(p.r) === ROAD_INDEX && Math.floor(p.c) === ROAD_INDEX)).toBe(false);
    for (const id of ['biblioteca', 'escuela', 'taller', 'estudio_artista'] as const) expect(plots[id].some(onRoad)).toBe(false);
  });

  it('orders plots from nearest to farthest from the building', () => {
    const plots = piecePlots(DEFAULT_LAYOUT).biblioteca;
    const slot = BUILDING_SLOTS[DEFAULT_LAYOUT.biblioteca];
    const distance = (p: GridPoint): number => Math.hypot(p.r - slot.r - 0.5, p.c - slot.c - 0.5);
    expect(distance(plots[0])).toBeLessThanOrEqual(distance(plots[plots.length - 1]));
  });

  it('follows the buildings when the layout changes and is deterministic', () => {
    const moved: Record<BuildingId, number> = { ...DEFAULT_LAYOUT, plaza: 8, biblioteca: 0 };
    const plots = piecePlots(moved);
    expect(plots.biblioteca.every(onRoad)).toBe(true);
    expect(plots.plaza.some(onRoad)).toBe(false);
    expect(piecePlots(moved)).toEqual(plots);
  });

  it('skips districts without a valid slot', () => {
    const broken = { ...DEFAULT_LAYOUT, taller: 99 } as Record<BuildingId, number>;
    expect(piecePlots(broken).taller).toEqual([]);
  });

  it('shares scarce plots in turns and stops when they run out', () => {
    const cells: GridPoint[] = [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }];
    const out = allocatePlots(cells, [
      { id: 'biblioteca', ranking: [0, 1, 2] },
      { id: 'escuela', ranking: [0, 2, 1] },
    ]);
    expect(out).toEqual({ biblioteca: [cells[0], cells[1]], escuela: [cells[2]] });
  });
});

describe('placing pieces', () => {
  const plots = piecePlots(DEFAULT_LAYOUT).biblioteca;

  it('seeds positions by session id', () => {
    expect(pieceSeed('abc')).toBe(pieceSeed('abc'));
    expect(pieceSeed('abc')).not.toBe(pieceSeed('abd'));
    expect(pieceSeed('')).toBe(0x811c9dc5);
  });

  it('is deterministic and independent of input order, never using the manzana plot', () => {
    const pieces = [...Array.from({ length: 9 }, (_, i) => piece(i)), piece(3, { id: 'same-day' })];
    const a = placePieces(pieces, plots);
    const b = placePieces([...pieces].reverse(), plots);
    const byId = (placement: typeof a): Record<string, string> => Object.fromEntries(placement.placed.map((p) => [p.piece.id, key(p.plot)]));
    expect(byId(a)).toEqual(byId(b));
    expect(new Set(Object.values(byId(a))).size).toBe(10);
    expect(Object.values(byId(a))).not.toContain(key(plots[0]));
    expect(a.overflow).toBe(0);
  });

  it('does not move older pieces when a new one arrives', () => {
    const pieces = Array.from({ length: 8 }, (_, i) => piece(i));
    const before = placePieces(pieces, plots);
    const after = placePieces([...pieces, piece(99)], plots);
    for (const placed of before.placed) {
      expect(key(after.placed.find((p) => p.piece.id === placed.piece.id)?.plot ?? { r: -1, c: -1 })).toBe(key(placed.plot));
    }
  });

  it('sends the oldest pieces to the manzana when plots run out', () => {
    const pieces = Array.from({ length: 5 }, (_, i) => piece(i));
    const placement = placePieces(pieces, plots.slice(0, 3));
    expect(placement.overflow).toBe(3);
    expect(placement.placed.map((p) => p.piece.id).sort()).toEqual(['p-3', 'p-4']);
    expect(placePieces(pieces, [])).toEqual({ placed: [], overflow: 5 });
  });
});

describe('piecesQuerySchema', () => {
  it('accepts an optional district and nothing else', () => {
    expect(piecesQuerySchema.safeParse({}).success).toBe(true);
    expect(piecesQuerySchema.safeParse({ district: 'lectura' }).success).toBe(true);
    expect(piecesQuerySchema.safeParse({ district: 'biblioteca' }).success).toBe(false);
    expect(piecesQuerySchema.safeParse({ district: 'lectura', x: 1 }).success).toBe(false);
  });
});
