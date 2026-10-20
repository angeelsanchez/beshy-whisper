import { describe, it, expect } from 'vitest';
import { MAX_UNLOCK_LINES, unlockedFeatureLines } from '@/components/billing/unlock-lines';
import { PLAN_FEATURES, featureLine } from '@/lib/pricing';

function linesSharedWithBase(plan: 'plus' | 'pro'): string[] {
  return PLAN_FEATURES.filter((feature) => JSON.stringify(feature.base) === JSON.stringify(feature[plan])).map((feature) =>
    featureLine(feature, feature[plan])
  );
}

describe('unlockedFeatureLines', () => {
  it.each(['plus', 'pro'] as const)('lists up to four %s rows, none of them already in Base', (plan) => {
    const lines = unlockedFeatureLines(plan);
    expect(lines).toHaveLength(MAX_UNLOCK_LINES);
    const shared = linesSharedWithBase(plan);
    expect(lines.some((line) => shared.includes(line))).toBe(false);
  });

  it('puts the plan headlines first', () => {
    expect(unlockedFeatureLines('plus')).toEqual([
      'Estadísticas: 12 meses',
      'Divide tu sapo en pasos',
      'Hábitos: 10 activos',
      'Partners de accountability: 3',
    ]);
    expect(unlockedFeatureLines('pro')[0]).toBe('Tus propias preguntas guiadas de mañana y noche');
  });

  it('fills up with other upgrades beyond the headlines without repeating', () => {
    const lines = unlockedFeatureLines('pro', 6);
    expect(lines).toHaveLength(6);
    expect(new Set(lines).size).toBe(6);
  });
});
