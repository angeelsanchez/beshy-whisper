import { DEFAULT_TOWN_SETTINGS, EMPTY_TOWN_INPUTS, deriveTown, type TownInputs, type TownSettings, type TownView } from '@/lib/town';
import type { PlanCode } from '@/lib/pricing';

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
