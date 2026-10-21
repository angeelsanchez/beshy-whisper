import { DEFAULT_TOWN_SETTINGS, EMPTY_TOWN_INPUTS, deriveTown, type TownInputs, type TownSettings, type TownView } from '@/lib/town';
import type { PlanCode } from '@/lib/pricing';
import type { DistrictPieces, TownPiece } from '@/lib/town-pieces';

const HOUR = 60;

export function makeTown(plan: PlanCode = 'pro', inputs: Partial<TownInputs> = {}, settings: Partial<TownSettings> = {}): TownView {
  return deriveTown({
    inputs: {
      ...EMPTY_TOWN_INPUTS,
      minutesByKind: { lectura: 6 * HOUR, estudio: 45 * HOUR, trabajo: 30, creacion: 0, otro: 120 * HOUR },
      lastStatusByKind: { trabajo: 'abandoned' },
      focusDays: 31,
      frogsEaten: 3,
      habitCompletions: 30,
      ...inputs,
    },
    settings: { ...DEFAULT_TOWN_SETTINGS, ...settings },
    plan,
    now: new Date('2026-10-21T10:00:00Z'),
  });
}

export function makePiece(i: number, overrides: Partial<TownPiece> = {}): TownPiece {
  return {
    id: `piece-${i}`,
    kind: 'lectura',
    size: 'M',
    status: 'finished',
    date: new Date(Date.UTC(2026, 9, 1 + i, 9)).toISOString(),
    minutes: 25,
    hasNote: false,
    ...overrides,
  };
}

/** Lectura con placa y andamio, estudio con manzana, trabajo bloqueado, creación vacía y plaza con una pieza. */
export function makeDistrictPieces(): DistrictPieces[] {
  return [
    {
      kind: 'lectura',
      lock: null,
      total: 3,
      older: 0,
      pieces: [
        makePiece(3, { hasNote: true }),
        makePiece(2, { status: 'abandoned', size: 'XS', minutes: 12 }),
        makePiece(1, { size: 'XL', minutes: 95 }),
      ],
    },
    {
      kind: 'estudio',
      lock: null,
      total: 30,
      older: 6,
      pieces: Array.from({ length: 24 }, (_, i) => makePiece(10 + i, { id: `aula-${i}`, kind: 'estudio', size: 'S', minutes: 18 })),
    },
    { kind: 'trabajo', lock: 'plus', total: 2, older: 0, pieces: [] },
    { kind: 'creacion', lock: null, total: 0, older: 0, pieces: [] },
    { kind: 'otro', lock: null, total: 1, older: 0, pieces: [makePiece(5, { id: 'kiosk', kind: 'otro', size: 'L', minutes: 55 })] },
  ];
}
