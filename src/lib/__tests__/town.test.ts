import { describe, it, expect, vi } from 'vitest';
import {
  BUILDING_IDS,
  BUILDING_SLOTS,
  DEFAULT_LAYOUT,
  DISTRICTS,
  HABIT_DETAILS,
  LEVEL_THRESHOLD_MINUTES,
  MAX_BUILDING_LEVEL,
  TREE_SPOTS,
} from '@/data/town-buildings';
import { FOCUS_DAILY_CAP_MINUTES, FOCUS_KINDS } from '@/lib/focus-sessions';
import {
  BASE_DISTRICT_COOLDOWN_DAYS,
  BUILDING_NAMES,
  DEFAULT_TOWN_SETTINGS,
  DISTRICT_BY_KIND,
  EMPTY_TOWN_INPUTS,
  TOWN_DAILY_CAP_MINUTES,
  TOWN_KINDS,
  TOWN_TIER_LIMITS,
  UNKNOWN_USER_NAME,
  baseDistrictChangeAvailableAt,
  clampLevel,
  computeGrowth,
  deriveTown,
  detailsForHabits,
  growthQuerySchema,
  isRestDay,
  levelForMinutes,
  levelProgress,
  minutesForLevel,
  moveBuilding,
  nextHabitDetail,
  nextLevelMinutes,
  parseLayout,
  userDisplayName,
  planSettingsUpdate,
  plaquesQuerySchema,
  resolveBaseDistrict,
  resolveLayout,
  toVisitorTown,
  totalMinutes,
  townSettingsPatchSchema,
  townUserIdSchema,
  treesForFrogs,
  visitNoteSchema,
  type TownInputs,
  type TownSettings,
} from '@/lib/town';

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: {} }));

const NOW = new Date('2026-10-21T10:00:00Z');
const HOUR = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

function inputs(overrides: Partial<TownInputs> = {}): TownInputs {
  return { ...EMPTY_TOWN_INPUTS, ...overrides, minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, ...overrides.minutesByKind } };
}

function settings(overrides: Partial<TownSettings> = {}): TownSettings {
  return { ...DEFAULT_TOWN_SETTINGS, ...overrides };
}

describe('town data', () => {
  it('keeps thresholds ascending at 1/5/15/40/100 hours and one district per focus kind', () => {
    expect(LEVEL_THRESHOLD_MINUTES).toEqual([60, 300, 900, 2400, 6000]);
    expect(MAX_BUILDING_LEVEL).toBe(5);
    expect(TOWN_KINDS).toEqual(FOCUS_KINDS);
    expect(DISTRICTS.map((d) => d.kind)).toEqual([...FOCUS_KINDS]);
    for (const d of DISTRICTS) {
      expect(d.levelNames).toHaveLength(MAX_BUILDING_LEVEL + 1);
      expect(d.milestones).toHaveLength(MAX_BUILDING_LEVEL + 1);
    }
    expect(TOWN_DAILY_CAP_MINUTES).toBe(FOCUS_DAILY_CAP_MINUTES);
  });

  it('gives every building a distinct default slot and a name', () => {
    const slots = BUILDING_IDS.map((id) => DEFAULT_LAYOUT[id]);
    expect(new Set(slots).size).toBe(BUILDING_IDS.length);
    expect(slots.every((s) => s >= 0 && s < BUILDING_SLOTS.length)).toBe(true);
    expect(BUILDING_SLOTS.length).toBeGreaterThan(BUILDING_IDS.length);
    for (const id of BUILDING_IDS) expect(BUILDING_NAMES[id]).toBeTruthy();
    expect(DISTRICT_BY_KIND.lectura.buildingId).toBe('biblioteca');
  });

  it('keeps habit details ordered by threshold', () => {
    const thresholds = HABIT_DETAILS.map((d) => d.threshold);
    expect([...thresholds].sort((a, b) => a - b)).toEqual(thresholds);
  });
});

describe('level maths', () => {
  it('derives the level from valid minutes at each threshold', () => {
    expect(levelForMinutes(0)).toBe(0);
    expect(levelForMinutes(59)).toBe(0);
    expect(levelForMinutes(60)).toBe(1);
    expect(levelForMinutes(5 * HOUR - 1)).toBe(1);
    expect(levelForMinutes(5 * HOUR)).toBe(2);
    expect(levelForMinutes(15 * HOUR)).toBe(3);
    expect(levelForMinutes(40 * HOUR)).toBe(4);
    expect(levelForMinutes(100 * HOUR)).toBe(5);
    expect(levelForMinutes(10_000 * HOUR)).toBe(5);
  });

  it('maps levels back to minutes and finds the next threshold', () => {
    expect(minutesForLevel(0)).toBe(0);
    expect(minutesForLevel(-1)).toBe(0);
    expect(minutesForLevel(3)).toBe(900);
    expect(minutesForLevel(9)).toBe(6000);
    expect(nextLevelMinutes(0)).toBe(60);
    expect(nextLevelMinutes(61)).toBe(300);
    expect(nextLevelMinutes(6000)).toBeNull();
  });

  it('computes progress within the visible level and fills it at the cap', () => {
    expect(levelProgress(0, 5)).toBe(0);
    expect(levelProgress(30, 5)).toBeCloseTo(0.5);
    expect(levelProgress(180, 5)).toBeCloseTo(0.5);
    expect(levelProgress(400, 2)).toBe(1);
    expect(levelProgress(6000, 5)).toBe(1);
  });

  it('clamps a level to the plan cap', () => {
    expect(clampLevel(5, 2)).toBe(2);
    expect(clampLevel(1, 4)).toBe(1);
  });
});

describe('base district', () => {
  it('uses the chosen district, else the one with most minutes (ties keep the fixed order)', () => {
    expect(resolveBaseDistrict(settings({ baseDistrict: 'otro' }), inputs().minutesByKind)).toBe('otro');
    expect(resolveBaseDistrict(settings(), inputs().minutesByKind)).toBe('lectura');
    expect(resolveBaseDistrict(settings(), inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, trabajo: 5, estudio: 5 } }).minutesByKind)).toBe('estudio');
  });

  it('applies a cooldown after a change', () => {
    expect(baseDistrictChangeAvailableAt(settings(), NOW)).toBeNull();
    const changed = new Date(NOW.getTime() - DAY_MS).toISOString();
    const available = baseDistrictChangeAvailableAt(settings({ baseDistrictChangedAt: changed }), NOW);
    expect(available).toBe(new Date(NOW.getTime() + (BASE_DISTRICT_COOLDOWN_DAYS - 1) * DAY_MS).toISOString());
    const old = new Date(NOW.getTime() - BASE_DISTRICT_COOLDOWN_DAYS * DAY_MS).toISOString();
    expect(baseDistrictChangeAvailableAt(settings({ baseDistrictChangedAt: old }), NOW)).toBeNull();
  });
});

describe('layout', () => {
  it('parses stored JSON defensively', () => {
    expect(parseLayout(null)).toEqual({});
    expect(parseLayout([1, 2])).toEqual({});
    expect(parseLayout('x')).toEqual({});
    expect(parseLayout({ biblioteca: 4, escuela: 99, taller: 1.5, hacker: 2, faro: '3' })).toEqual({ biblioteca: 4 });
  });

  it('resolves custom slots first, then defaults, then the first free slot', () => {
    expect(resolveLayout({})).toEqual(DEFAULT_LAYOUT);
    const layout = resolveLayout({ faro: DEFAULT_LAYOUT.plaza, escuela: DEFAULT_LAYOUT.plaza });
    expect(layout.escuela).toBe(DEFAULT_LAYOUT.plaza);
    expect(layout.faro).toBe(DEFAULT_LAYOUT.faro);
    expect(layout.plaza).toBe(DEFAULT_LAYOUT.escuela);
    expect(new Set(Object.values(layout)).size).toBe(BUILDING_IDS.length);
    expect(resolveLayout({ biblioteca: 42 }).biblioteca).toBe(DEFAULT_LAYOUT.biblioteca);
  });

  it('moves a building and swaps with an occupant', () => {
    const swapped = moveBuilding(DEFAULT_LAYOUT, 'biblioteca', DEFAULT_LAYOUT.plaza);
    expect(swapped.biblioteca).toBe(DEFAULT_LAYOUT.plaza);
    expect(swapped.plaza).toBe(DEFAULT_LAYOUT.biblioteca);
    const moved = moveBuilding(DEFAULT_LAYOUT, 'faro', 8);
    expect(moved.faro).toBe(8);
    expect(moved.plaza).toBe(DEFAULT_LAYOUT.plaza);
  });
});

describe('trees and details', () => {
  it('plants one tree per eaten frog and grows them once every spot is used', () => {
    expect(treesForFrogs(0)).toEqual([]);
    expect(treesForFrogs(-3)).toEqual([]);
    expect(treesForFrogs(2)).toEqual([{ spot: 0, stage: 1 }, { spot: 1, stage: 1 }]);
    const spots = TREE_SPOTS.length;
    const full = treesForFrogs(spots + 1);
    expect(full).toHaveLength(spots);
    expect(full[0].stage).toBe(2);
    expect(full[1].stage).toBe(1);
    expect(treesForFrogs(spots * 10).every((t) => t.stage === 3)).toBe(true);
  });

  it('adds habit details at thresholds and reports the next one', () => {
    expect(detailsForHabits(0)).toEqual([]);
    expect(detailsForHabits(7).map((d) => d.id)).toEqual(['banco-1', 'farola-1']);
    expect(nextHabitDetail(7)).toEqual({ label: 'Otra farola en la calle mayor', threshold: 14 });
    expect(nextHabitDetail(10_000)).toBeNull();
  });
});

describe('deriveTown', () => {
  const rich = inputs({
    minutesByKind: { lectura: 100 * HOUR, estudio: 15 * HOUR, trabajo: 30, creacion: 0, otro: 2 * HOUR },
    lastStatusByKind: { trabajo: 'abandoned', estudio: 'finished' },
    focusDays: 30,
    frogsEaten: 100,
    habitCompletions: 21,
  });

  it('Pro sees every district at its real level plus reached specials', () => {
    const town = deriveTown({ inputs: rich, settings: settings({ name: 'Villatinta' }), plan: 'pro', now: NOW });
    expect(town.name).toBe('Villatinta');
    expect(town.totals.minutes).toBe(totalMinutes(rich.minutesByKind));
    const lib = town.districts.find((d) => d.kind === 'lectura');
    expect(lib).toMatchObject({ level: 5, builtLevel: 5, lock: null, hiddenLevels: false, nextLevelMinutes: null, levelName: 'Biblioteca con sala de lectura' });
    const workshop = town.districts.find((d) => d.kind === 'trabajo');
    expect(workshop).toMatchObject({ level: 0, scaffolding: true, nextLevelMinutes: 60, milestone: null });
    expect(town.specials.map((s) => [s.id, s.reached, s.lock])).toEqual([
      ['observatorio', true, null],
      ['faro', true, null],
      ['torre_reloj', true, null],
    ]);
    const scene = new Map(town.scene.buildings.map((b) => [b.id, b]));
    expect(scene.get('taller')).toMatchObject({ state: 'foundation', scaffolding: true, label: 'Taller: cimientos, con andamio' });
    expect(scene.get('estudio_artista')).toMatchObject({ state: 'empty', label: 'Estudio de artista: solar sin construir' });
    expect(scene.get('biblioteca')).toMatchObject({ state: 'built', progress: 1, label: 'Biblioteca, nivel 5: Biblioteca con sala de lectura' });
    expect(scene.get('faro')).toMatchObject({ state: 'built', level: 1, label: 'Faro' });
    expect(town.scene.trees).toHaveLength(TREE_SPOTS.length);
    expect(town.scene.details).toHaveLength(4);
    expect(town.settings).toMatchObject({ baseDistrict: 'lectura', baseDistrictChosen: false, layout: DEFAULT_LAYOUT });
  });

  it('Plus sees all districts capped at level 4 and specials locked as Pro', () => {
    const town = deriveTown({ inputs: rich, settings: settings(), plan: 'plus', now: NOW });
    const lib = town.districts.find((d) => d.kind === 'lectura');
    expect(lib).toMatchObject({ level: 4, builtLevel: 5, hiddenLevels: true, lock: null });
    expect(town.specials.every((s) => s.lock === 'pro')).toBe(true);
    const special = town.scene.buildings.find((b) => b.id === 'observatorio');
    expect(special).toMatchObject({ state: 'locked', label: 'Observatorio: edificio especial de Pro' });
  });

  it('Base sees one district (its choice) up to level 2 and the rest locked as Plus', () => {
    const town = deriveTown({ inputs: rich, settings: settings({ baseDistrict: 'estudio' }), plan: 'free', now: NOW });
    const school = town.districts.find((d) => d.kind === 'estudio');
    expect(school).toMatchObject({ level: 2, builtLevel: 3, hiddenLevels: true, lock: null, levelCap: 2 });
    const lib = town.districts.find((d) => d.kind === 'lectura');
    expect(lib).toMatchObject({ level: 0, builtLevel: 5, lock: 'plus', hiddenLevels: false, scaffolding: false });
    const scene = town.scene.buildings.find((b) => b.id === 'biblioteca');
    expect(scene).toMatchObject({ state: 'locked', progress: 0, label: 'Biblioteca: disponible en Plus' });
    const workshopScene = town.scene.buildings.find((b) => b.id === 'taller');
    expect(workshopScene?.scaffolding).toBe(false);
  });

  it('shows an unreached special for Pro as an empty plot', () => {
    const town = deriveTown({ inputs: inputs(), settings: settings(), plan: 'pro', now: NOW });
    const special = town.scene.buildings.find((b) => b.id === 'torre_reloj');
    expect(special).toMatchObject({ state: 'empty', label: 'Torre del reloj: aún no construido' });
    expect(town.specials[0]).toMatchObject({ current: 0, reached: false });
  });

  it('applies a chosen layout', () => {
    const town = deriveTown({ inputs: inputs(), settings: settings({ layout: { biblioteca: 8 } }), plan: 'pro', now: NOW });
    expect(town.scene.buildings.find((b) => b.id === 'biblioteca')?.slot).toBe(8);
  });
});

describe('toVisitorTown', () => {
  it('hides minutes, plan, locked states and unbuilt specials', () => {
    const town = deriveTown({
      inputs: inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, lectura: 3 * HOUR, estudio: 10 }, frogsEaten: 100 }),
      settings: settings({ baseDistrict: 'lectura' }),
      plan: 'free',
      now: NOW,
    });
    const visit = toVisitorTown({ town, ownerId: 'o1', ownerName: 'Ana', noteLeftToday: true });
    expect(Object.keys(visit).sort()).toEqual(['name', 'noteLeftToday', 'ownerId', 'ownerName', 'scene']);
    expect(visit.scene.buildings.some((b) => b.id === 'faro' || b.id === 'observatorio')).toBe(false);
    const school = visit.scene.buildings.find((b) => b.id === 'escuela');
    expect(school).toMatchObject({ state: 'empty', lock: null, level: 0, label: 'Escuela: solar' });
    const lib = visit.scene.buildings.find((b) => b.id === 'biblioteca');
    expect(lib).toMatchObject({ state: 'built', progress: 1 });
    const plaza = visit.scene.buildings.find((b) => b.id === 'plaza');
    expect(plaza?.state).toBe('empty');

    const pro = deriveTown({ inputs: inputs({ frogsEaten: 100 }), settings: settings(), plan: 'pro', now: NOW });
    const proVisit = toVisitorTown({ town: pro, ownerId: 'o1', ownerName: 'Ana', noteLeftToday: false });
    expect(proVisit.scene.buildings.map((b) => b.id)).toContain('faro');
    expect(proVisit.scene.buildings.find((b) => b.id === 'biblioteca')?.progress).toBe(0);
  });
});

describe('userDisplayName', () => {
  it('prefers the name, like profiles and DMs, and falls back to alias then a neutral label', () => {
    expect(userDisplayName({ name: 'Bruno', alias: 'BSY046' })).toBe('Bruno');
    expect(userDisplayName({ name: '  ', alias: 'BSY046' })).toBe('BSY046');
    expect(userDisplayName({ name: null, alias: ' ' })).toBe(UNKNOWN_USER_NAME);
    expect(userDisplayName(null)).toBe('Usuario');
    expect(userDisplayName(undefined)).toBe('Usuario');
  });
});

describe('computeGrowth', () => {
  const base = { settings: settings(), plan: 'pro' as const };

  it('reports a level-up when the session crosses a threshold', () => {
    const growth = computeGrowth({ ...base, kind: 'lectura', sessionMinutes: 30, inputs: inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, lectura: 70 } }) });
    expect(growth).toMatchObject({ visible: true, buildingId: 'biblioteca', name: 'Biblioteca', levelBefore: 0, levelAfter: 1, leveledUp: true, levelName: 'Caseta de libros', lock: null });
  });

  it('reports plain growth without a level-up', () => {
    const growth = computeGrowth({ ...base, kind: 'otro', sessionMinutes: 10, inputs: inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, otro: 30 } }) });
    expect(growth).toMatchObject({ leveledUp: false, levelAfter: 0, buildingId: 'plaza' });
  });

  it('never goes negative, clamps by plan and flags locked districts', () => {
    const capped = computeGrowth({ kind: 'lectura', sessionMinutes: 999, settings: settings(), plan: 'free', inputs: inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, lectura: 100 * HOUR } }) });
    expect(capped).toMatchObject({ levelBefore: 2, levelAfter: 2, leveledUp: false, lock: null });
    const locked = computeGrowth({ kind: 'trabajo', sessionMinutes: 60, settings: settings({ baseDistrict: 'lectura' }), plan: 'free', inputs: inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, trabajo: 60 } }) });
    expect(locked).toMatchObject({ lock: 'plus', levelBefore: 0, levelAfter: 0 });
    const tiny = computeGrowth({ ...base, kind: 'estudio', sessionMinutes: 50, inputs: inputs({ minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, estudio: 20 } }) });
    expect(tiny.levelBefore).toBe(0);
  });

  it('is invisible in paper mode or with zero minutes', () => {
    const paper = computeGrowth({ kind: 'lectura', sessionMinutes: 30, settings: settings({ paperMode: true }), plan: 'pro', inputs: inputs() });
    expect(paper.visible).toBe(false);
    expect(computeGrowth({ ...base, kind: 'lectura', sessionMinutes: 0, inputs: inputs() }).visible).toBe(false);
  });
});

describe('rest day', () => {
  it('matches the chosen weekday only', () => {
    const wednesday = new Date(2026, 9, 21);
    expect(isRestDay(null, wednesday)).toBe(false);
    expect(isRestDay(3, wednesday)).toBe(true);
    expect(isRestDay(0, wednesday)).toBe(false);
  });
});

describe('tier limits', () => {
  it('follows the plan table: Base 1 barrio/2, Plus all/4, Pro all/5 + specials + name + layout', () => {
    expect(TOWN_TIER_LIMITS.free).toEqual({ allDistricts: false, maxLevel: 2, specials: false, customName: false, customLayout: false });
    expect(TOWN_TIER_LIMITS.plus).toEqual({ allDistricts: true, maxLevel: 4, specials: false, customName: false, customLayout: false });
    expect(TOWN_TIER_LIMITS.pro).toEqual({ allDistricts: true, maxLevel: 5, specials: true, customName: true, customLayout: true });
  });
});

describe('planSettingsUpdate', () => {
  const current = settings();

  it('passes simple toggles for every plan', () => {
    const result = planSettingsUpdate({ patch: { paperMode: true, restWeekday: 0, visitsEnabled: false }, current, plan: 'free', now: NOW });
    expect(result).toEqual({ ok: true, update: { name: undefined, paperMode: true, restWeekday: 0, visitsEnabled: false, layout: undefined } });
  });

  it('gates naming and layout to Pro but always allows clearing the name', () => {
    expect(planSettingsUpdate({ patch: { name: 'Mi pueblo' }, current, plan: 'plus', now: NOW })).toEqual({ ok: false, reason: 'upgrade', feature: 'name' });
    expect(planSettingsUpdate({ patch: { layout: { faro: 8 } }, current, plan: 'free', now: NOW })).toEqual({ ok: false, reason: 'upgrade', feature: 'layout' });
    expect(planSettingsUpdate({ patch: { name: null }, current, plan: 'free', now: NOW })).toMatchObject({ ok: true, update: { name: null } });
    expect(planSettingsUpdate({ patch: { name: 'Villa', layout: { faro: 8 } }, current, plan: 'pro', now: NOW })).toMatchObject({ ok: true, update: { name: 'Villa', layout: { faro: 8 } } });
  });

  it('stamps the first base-district choice and enforces the cooldown on Base only', () => {
    const first = planSettingsUpdate({ patch: { baseDistrict: 'estudio' }, current, plan: 'free', now: NOW });
    expect(first).toMatchObject({ ok: true, update: { baseDistrict: 'estudio', baseDistrictChangedAt: NOW.toISOString() } });
    const recent = settings({ baseDistrict: 'estudio', baseDistrictChangedAt: new Date(NOW.getTime() - DAY_MS).toISOString() });
    const blocked = planSettingsUpdate({ patch: { baseDistrict: 'lectura' }, current: recent, plan: 'free', now: NOW });
    expect(blocked).toMatchObject({ ok: false, reason: 'cooldown' });
    expect(planSettingsUpdate({ patch: { baseDistrict: 'lectura' }, current: recent, plan: 'plus', now: NOW })).toMatchObject({ ok: true, update: { baseDistrict: 'lectura' } });
    const same = planSettingsUpdate({ patch: { baseDistrict: 'estudio' }, current: recent, plan: 'free', now: NOW });
    expect(same).toMatchObject({ ok: true });
    expect(same.ok && same.update.baseDistrict).toBeUndefined();
    const legacy = settings({ baseDistrict: 'estudio', baseDistrictChangedAt: null });
    expect(planSettingsUpdate({ patch: { baseDistrict: 'otro' }, current: legacy, plan: 'free', now: NOW })).toMatchObject({ ok: true });
  });
});

describe('schemas', () => {
  it('validates a settings patch strictly', () => {
    expect(townSettingsPatchSchema.safeParse({}).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ paperMode: true, hacker: 1 }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ restWeekday: 7 }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ restWeekday: null }).success).toBe(true);
    expect(townSettingsPatchSchema.safeParse({ baseDistrict: 'magia' }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ name: '  Villatinta  ' }).data).toEqual({ name: 'Villatinta' });
    expect(townSettingsPatchSchema.safeParse({ name: 'a'.repeat(41) }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ name: 'dos\nlíneas' }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ layout: { faro: 1, plaza: 1 } }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ layout: { faro: 9 } }).success).toBe(false);
    expect(townSettingsPatchSchema.safeParse({ layout: { faro: 8, plaza: 1 } }).success).toBe(true);
  });

  it('validates notes, queries and ids', () => {
    expect(visitNoteSchema.safeParse({ body: '  hola  ' }).data).toEqual({ body: 'hola' });
    expect(visitNoteSchema.safeParse({ body: '' }).success).toBe(false);
    expect(visitNoteSchema.safeParse({ body: 'x'.repeat(141) }).success).toBe(false);
    expect(visitNoteSchema.safeParse({ body: 'a\tb' }).success).toBe(false);
    expect(plaquesQuerySchema.safeParse({ kind: 'lectura' }).success).toBe(true);
    expect(plaquesQuerySchema.safeParse({ kind: null }).success).toBe(false);
    expect(growthQuerySchema.safeParse({ sessionId: 'nope' }).success).toBe(false);
    expect(townUserIdSchema.safeParse('550e8400-e29b-41d4-a716-446655440000').success).toBe(true);
  });
});
