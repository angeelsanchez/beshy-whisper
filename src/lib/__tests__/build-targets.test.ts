import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  BUILD_TARGETS,
  LAST_BUILD_TARGET_KEY,
  baseDistrictConfirmation,
  buildChoice,
  buildDayLine,
  buildHref,
  buildLevelName,
  buildProgressLine,
  buildTargetFor,
  buildTargetName,
  buildsByDay,
  estimateMinutes,
  formatMinutes,
  growthDetail,
  growthHeadline,
  isTargetLocked,
  kindFromBuildParam,
  needsDistrictChoice,
  pickInitialTarget,
  plaqueLabel,
  readLastBuildTarget,
  runningHeader,
  saveLastBuildTarget,
} from '@/lib/build-targets';
import { DEFAULT_TOWN_SETTINGS, EMPTY_TOWN_INPUTS, deriveTown, type TownGrowth, type TownSettings } from '@/lib/town';
import type { FocusKind } from '@/lib/focus-sessions';
import type { PlanCode } from '@/lib/pricing';

const HOUR = 60;
const NOW = new Date('2026-10-21T10:00:00Z');

function town(plan: PlanCode, settings: Partial<TownSettings> = {}, minutes: Partial<Record<FocusKind, number>> = {}) {
  return deriveTown({
    inputs: { ...EMPTY_TOWN_INPUTS, minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, ...minutes } },
    settings: { ...DEFAULT_TOWN_SETTINGS, ...settings },
    plan,
    now: NOW,
  });
}

function growth(overrides: Partial<TownGrowth> = {}): TownGrowth {
  return {
    visible: true, buildingId: 'biblioteca', name: 'Biblioteca', minutes: 25, levelBefore: 1, levelAfter: 1,
    leveledUp: false, levelName: 'Caseta de libros', lock: null, ...overrides,
  };
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('kind ↔ building mapping', () => {
  it('maps every focus kind to its district building', () => {
    expect(BUILD_TARGETS.map((t) => [t.kind, t.buildingId])).toEqual([
      ['lectura', 'biblioteca'], ['estudio', 'escuela'], ['trabajo', 'taller'], ['creacion', 'estudio_artista'], ['otro', 'plaza'],
    ]);
    expect(buildTargetName('creacion')).toBe('Estudio de artista');
    expect(buildTargetFor('nope' as FocusKind).buildingId).toBe('plaza');
  });

  it('validates the ?construir param against known building ids only', () => {
    expect(kindFromBuildParam('biblioteca')).toBe('lectura');
    expect(kindFromBuildParam('estudio_artista')).toBe('creacion');
    expect(kindFromBuildParam('lectura')).toBeNull();
    expect(kindFromBuildParam('observatorio')).toBeNull();
    expect(kindFromBuildParam(null)).toBeNull();
    expect(kindFromBuildParam(undefined)).toBeNull();
    expect(buildHref('trabajo')).toBe('/focus?construir=taller');
  });
});

describe('last building in localStorage', () => {
  it('round-trips a valid kind and ignores junk', () => {
    expect(readLastBuildTarget()).toBeNull();
    saveLastBuildTarget('estudio');
    expect(localStorage.getItem(LAST_BUILD_TARGET_KEY)).toBe('estudio');
    expect(readLastBuildTarget()).toBe('estudio');
    localStorage.setItem(LAST_BUILD_TARGET_KEY, 'hacking');
    expect(readLastBuildTarget()).toBeNull();
  });

  it('survives storage that throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readLastBuildTarget()).toBeNull();
    expect(() => saveLastBuildTarget('lectura')).not.toThrow();
  });
});

describe('copy', () => {
  it('formats minutes', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(95)).toBe('1 h 35 min');
  });

  it('builds the progress line with level, remaining time and plan caps', () => {
    expect(buildProgressLine({ minutes: 100, levelCap: 5 })).toBe('Nivel 1 · faltan 3 h 20 min para el nivel 2');
    expect(buildProgressLine({ minutes: 0, levelCap: 2 })).toBe('Solar · falta 1 h para el nivel 1');
    expect(buildProgressLine({ minutes: 59, levelCap: 2 })).toBe('Solar · falta 1 min para el nivel 1');
    expect(buildProgressLine({ minutes: 30, levelCap: 2 })).toBe('Solar · faltan 30 min para el nivel 1');
    expect(buildProgressLine({ minutes: -5, levelCap: 2 })).toBe('Solar · faltan 1 h 5 min para el nivel 1');
    expect(buildProgressLine({ minutes: 6 * HOUR, levelCap: 2 })).toBe('Nivel máximo de tu plan · las horas se guardan');
    expect(buildProgressLine({ minutes: 120 * HOUR, levelCap: 4 })).toBe('Nivel máximo de tu plan · las horas se guardan');
    expect(buildProgressLine({ minutes: 120 * HOUR, levelCap: 5 })).toBe('Nivel máximo · las horas se guardan');
  });

  it('names the visible level only when it adds something', () => {
    expect(buildLevelName('lectura', { minutes: 90, levelCap: 5 })).toBe('Caseta de libros');
    expect(buildLevelName('lectura', { minutes: 6 * HOUR, levelCap: 5 })).toBeNull();
    expect(buildLevelName('lectura', { minutes: 20 * HOUR, levelCap: 2 })).toBeNull();
    expect(buildLevelName('trabajo', { minutes: 20 * HOUR, levelCap: 5 })).toBe('Taller grande');
    expect(buildLevelName('lectura', { minutes: 0, levelCap: 5 })).toBeNull();
    expect(buildLevelName('nope' as FocusKind, { minutes: HOUR, levelCap: 5 })).toBe('Plaza empedrada');
  });

  it('labels running, finish and plaque by building', () => {
    expect(runningHeader('lectura')).toBe('Construyendo: Biblioteca');
    expect(growthHeadline('creacion', 25)).toBe('Tu estudio de artista ha crecido: +25 min');
    expect(growthHeadline('lectura', 90)).toBe('Tu biblioteca ha crecido: +1 h 30 min');
    expect(plaqueLabel('lectura')).toBe('¿En qué has trabajado? (quedará como placa en tu biblioteca)');
    expect(baseDistrictConfirmation('lectura')).toBe('Tu barrio será la biblioteca. Podrás cambiarlo en 7 días.');
    expect(baseDistrictConfirmation('trabajo')).toBe('Tu barrio será el taller. Podrás cambiarlo en 7 días.');
  });

  it('adds a level-up or lock line after a session', () => {
    expect(growthDetail(growth())).toBeNull();
    expect(growthDetail(growth({ leveledUp: true, levelAfter: 2, levelName: 'Biblioteca' }))).toBe('Ha llegado al nivel 2: biblioteca.');
    expect(growthDetail(growth({ lock: 'plus' }))).toBe('Este tiempo queda guardado en tu biblioteca. Con Plus se ve en tu pueblo.');
  });
});

describe('buildChoice', () => {
  it('shows every card open without progress when the town is unknown', () => {
    const choice = buildChoice(null);
    expect(choice.needsDistrictChoice).toBe(false);
    expect(choice.levelCap).toBeNull();
    expect(choice.cards.every((c) => !c.locked && c.progressLine === null && c.progress === null && c.levelName === null)).toBe(true);
  });

  it('locks other districts for Base once a district is chosen', () => {
    const t = town('free', { baseDistrict: 'estudio' }, { estudio: 90, lectura: 10 * HOUR });
    const choice = buildChoice(t);
    expect(choice.needsDistrictChoice).toBe(false);
    const byKind = Object.fromEntries(choice.cards.map((c) => [c.target.kind, c]));
    expect(byKind.estudio).toMatchObject({ locked: false, levelName: 'Aula al aire libre', minutes: 90 });
    expect(byKind.estudio.progressLine).toBe('Nivel 1 · faltan 3 h 30 min para el nivel 2');
    expect(byKind.estudio.progress).toBeCloseTo(30 / 240);
    expect(byKind.lectura).toMatchObject({ locked: true, levelName: null, progressLine: null, progress: null });
    expect(isTargetLocked(t, 'lectura')).toBe(true);
    expect(isTargetLocked(t, 'estudio')).toBe(false);
  });

  it('lets Base without a chosen district pick any card (real minutes shown)', () => {
    const t = town('free', {}, { lectura: 6 * HOUR });
    expect(needsDistrictChoice(t)).toBe(true);
    const choice = buildChoice(t);
    expect(choice.needsDistrictChoice).toBe(true);
    expect(choice.cards.every((c) => !c.locked)).toBe(true);
    expect(choice.cards[0].progressLine).toBe('Nivel máximo de tu plan · las horas se guardan');
  });

  it('opens everything for Plus/Pro', () => {
    const t = town('plus');
    expect(needsDistrictChoice(t)).toBe(false);
    expect(needsDistrictChoice(null)).toBe(false);
    expect(buildChoice(t).cards.every((c) => !c.locked)).toBe(true);
    expect(buildChoice(t).levelCap).toBe(4);
  });

  it('copes with a town that lacks a district row', () => {
    const t = town('pro');
    const partial = { ...t, districts: t.districts.filter((d) => d.kind !== 'otro') };
    expect(buildChoice(partial).cards[4].minutes).toBe(0);
  });
});

describe('pickInitialTarget', () => {
  it('prefers the link, then the stored choice, then the Base district, then the first card', () => {
    const pro = town('pro');
    expect(pickInitialTarget({ requested: 'trabajo', stored: 'estudio', town: pro })).toBe('trabajo');
    expect(pickInitialTarget({ requested: null, stored: 'estudio', town: pro })).toBe('estudio');
    expect(pickInitialTarget({ requested: null, stored: null, town: pro })).toBe('lectura');
    expect(pickInitialTarget({ requested: null, stored: null, town: null })).toBe('lectura');
    expect(pickInitialTarget({ requested: 'otro', stored: null, town: null })).toBe('otro');
  });

  it('never preselects a locked card', () => {
    const base = town('free', { baseDistrict: 'creacion' });
    expect(pickInitialTarget({ requested: 'lectura', stored: 'estudio', town: base })).toBe('creacion');
    const unchosen = town('free', {}, { trabajo: 30 });
    expect(pickInitialTarget({ requested: null, stored: null, town: unchosen })).toBe('trabajo');
  });
});

describe('estimates and history', () => {
  it('adds whole elapsed minutes to the saved ones', () => {
    expect(estimateMinutes(100, 25 * 60_000 + 59_000)).toBe(125);
    expect(estimateMinutes(100, -1)).toBe(100);
  });

  it('groups finished minutes by local day and building', () => {
    const at = (h: number, d = 21): string => new Date(2026, 9, d, h).toISOString();
    const map = buildsByDay([
      { kind: 'trabajo', status: 'finished', startedAt: at(9), validMinutes: 50 },
      { kind: 'lectura', status: 'finished', startedAt: at(11), validMinutes: 25 },
      { kind: 'lectura', status: 'finished', startedAt: at(18), validMinutes: 10 },
      { kind: 'estudio', status: 'abandoned', startedAt: at(12), validMinutes: 0 },
      { kind: 'otro', status: 'finished', startedAt: at(12), validMinutes: 0 },
      { kind: 'creacion', status: 'finished', startedAt: at(12, 20), validMinutes: 90 },
    ]);
    expect(map.get('2026-10-21')).toEqual([{ kind: 'lectura', minutes: 35 }, { kind: 'trabajo', minutes: 50 }]);
    expect(map.get('2026-10-20')).toEqual([{ kind: 'creacion', minutes: 90 }]);
    expect(buildDayLine({ kind: 'lectura', minutes: 25 })).toBe('Biblioteca · 25 min');
  });
});
