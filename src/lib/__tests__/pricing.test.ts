import { describe, it, expect } from 'vitest';
import {
  PLANS,
  PLAN_FEATURES,
  FEATURE_GROUPS,
  formatPrice,
  monthlyEquivalent,
  TRIAL_DAYS,
  FOUNDERS_CAP,
  featureLine,
  featureValue,
  featuresByGroup,
  planHeadlines,
  parseFoundersStatus,
  foundersRemaining,
  foundersStatusSchema,
  formatPriceShort,
  proAnnualPremium,
  proPremium,
  remainingSlotsLabel,
  FIRST_WHISPER_PATH,
} from '../pricing';

describe('PLANS', () => {
  it('defines exactly free, plus and pro in that order', () => {
    expect(PLANS.map((p) => p.code)).toEqual(['free', 'plus', 'pro']);
  });

  it('free plan has no price', () => {
    expect(PLANS[0].price).toBeNull();
  });

  it('uses the v2 prices (IVA incluido)', () => {
    expect(PLANS[1].price).toEqual({ monthly: 5.99, semiannual: 29.99, annual: 39.99 });
    expect(PLANS[2].price).toEqual({ monthly: 6.99, semiannual: 32.99, annual: 44.99 });
  });

  it('plus and pro plans have monthly < semiannual < annual', () => {
    for (const plan of PLANS.slice(1)) {
      expect(plan.price).not.toBeNull();
      const price = plan.price!;
      expect(price.monthly).toBeLessThan(price.semiannual);
      expect(price.semiannual).toBeLessThan(price.annual);
    }
  });
});

describe('formatPrice', () => {
  it('formats with two decimals and Spanish locale separators', () => {
    expect(formatPrice(5.99)).toBe('5,99');
    expect(formatPrice(69.99)).toBe('69,99');
    expect(formatPrice(0)).toBe('0,00');
  });
});

describe('formatPriceShort', () => {
  it('drops decimals for whole amounts and keeps them otherwise', () => {
    expect(formatPriceShort(10)).toBe('10');
    expect(formatPriceShort(1000)).toBe('1000');
    expect(formatPriceShort(9.5)).toBe('9,50');
  });
});

describe('proAnnualPremium', () => {
  it('is the annual Pro minus annual Plus, rounded to cents', () => {
    expect(proAnnualPremium()).toBe(5);
  });

  it('returns 0 when a paid plan or its price is missing', () => {
    expect(proAnnualPremium([PLANS[0], PLANS[1]])).toBe(0);
    expect(proAnnualPremium([PLANS[1], { ...PLANS[2], price: null }])).toBe(0);
  });
});

describe('monthlyEquivalent', () => {
  const price = { monthly: 9.99, semiannual: 49.99, annual: 69.99 };

  it('returns the monthly price as-is for monthly interval', () => {
    expect(monthlyEquivalent(price, 'monthly')).toBe(9.99);
  });

  it('divides semiannual price by 6', () => {
    expect(monthlyEquivalent(price, 'semiannual')).toBeCloseTo(49.99 / 6, 5);
  });

  it('divides annual price by 12', () => {
    expect(monthlyEquivalent(price, 'annual')).toBeCloseTo(69.99 / 12, 5);
  });
});

describe('constants', () => {
  it('TRIAL_DAYS is 14', () => {
    expect(TRIAL_DAYS).toBe(14);
  });

  it('FOUNDERS_CAP is 25', () => {
    expect(FOUNDERS_CAP).toBe(25);
  });
});

describe('PLAN_FEATURES', () => {
  it('uses unique keys and only known groups', () => {
    const keys = PLAN_FEATURES.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const feature of PLAN_FEATURES) {
      expect(FEATURE_GROUPS).toContain(feature.group);
    }
  });

  it('every group has at least one row', () => {
    for (const group of FEATURE_GROUPS) {
      expect(featuresByGroup(group).length).toBeGreaterThan(0);
    }
  });

  it('matches what the server enforces for limits', () => {
    const byKey = (key: string) => PLAN_FEATURES.find((f) => f.key === key)!;
    expect(byKey('habits')).toMatchObject({
      base: { limit: '3 activos' },
      plus: { limit: '10 activos' },
      pro: { limit: 'ilimitados' },
    });
    expect(byKey('partners')).toMatchObject({ base: { limit: '1' }, plus: { limit: '3' }, pro: { limit: '10' } });
    expect(byKey('stats')).toMatchObject({
      base: { limit: '30 días' },
      plus: { limit: '12 meses' },
      pro: { limit: 'histórico completo' },
    });
    expect(byKey('manifestations').base).toEqual({ limit: '1 activa' });
  });

  it('keeps focus, the daily frog and the JSON export free, and frog extras paid', () => {
    const byKey = (key: string) => PLAN_FEATURES.find((f) => f.key === key)!;
    for (const key of ['focus', 'frog', 'export_data']) {
      expect(featureValue(byKey(key), 'free')).toBe('included');
    }
    for (const key of ['frog_steps', 'frog_templates', 'frog_reminders']) {
      expect(featureValue(byKey(key), 'free')).toBe('excluded');
      expect(featureValue(byKey(key), 'plus')).toBe('included');
    }
    for (const key of ['frog_shared', 'weekly_review', 'custom_questions']) {
      expect(featureValue(byKey(key), 'plus')).toBe('excluded');
      expect(featureValue(byKey(key), 'pro')).toBe('included');
    }
  });

  it('does not advertise features that are not built yet', () => {
    const labels = PLAN_FEATURES.map((f) => f.label.toLowerCase()).join(' | ');
    for (const word of ['bloqueo de apps', 'watch', 'widget', 'live activity']) {
      expect(labels).not.toContain(word);
    }
  });

  it('sells the town by districts and levels, with specials only in Pro', () => {
    const byKey = (key: string) => PLAN_FEATURES.find((f) => f.key === key)!;
    expect(byKey('town').base).toEqual({ limit: '1 barrio' });
    expect(byKey('town_levels').plus).toEqual({ limit: 'hasta 4' });
    expect(byKey('town_specials').plus).toBe('excluded');
    expect(byKey('town_specials').pro).toBe('included');
  });

  it('reserves creating initiatives for Pro and clean/PDF export for Plus and up', () => {
    const byKey = (key: string) => PLAN_FEATURES.find((f) => f.key === key)!;
    expect(featureValue(byKey('create_initiatives'), 'plus')).toBe('excluded');
    expect(featureValue(byKey('create_initiatives'), 'pro')).toBe('included');
    expect(featureValue(byKey('export_pdf'), 'free')).toBe('excluded');
    expect(featureValue(byKey('export_pdf'), 'plus')).toBe('included');
    expect(featureValue(byKey('join_initiatives'), 'free')).toBe('included');
  });

  it('never gives a lower tier more than a higher tier', () => {
    for (const feature of PLAN_FEATURES) {
      if (feature.plus === 'excluded') expect(feature.base).toBe('excluded');
      if (feature.pro === 'excluded') expect(feature.plus).toBe('excluded');
    }
  });
});

describe('featureLine / planHeadlines', () => {
  const habits = PLAN_FEATURES.find((f) => f.key === 'habits')!;

  it('appends the limit to the label', () => {
    expect(featureLine(habits, { limit: '3 activos' })).toBe('Hábitos: 3 activos');
  });

  it('uses the bare label for included/excluded values', () => {
    expect(featureLine(habits, 'included')).toBe('Hábitos');
    expect(featureLine(habits, 'excluded')).toBe('Hábitos');
  });

  it('derives 1 to 4 card lines per plan from the matrix', () => {
    for (const plan of PLANS) {
      expect(plan.features).toEqual(planHeadlines(plan.code));
      expect(plan.features.length).toBeGreaterThan(0);
      expect(plan.features.length).toBeLessThanOrEqual(4);
    }
    expect(PLANS[0].features).toContain('Hábitos: 3 activos');
    expect(PLANS[1].features).toContain('Hábitos: 10 activos');
    expect(PLANS[2].features).toContain('Hábitos: ilimitados');
  });
});

describe('founders status', () => {
  it('parses cap, enabled and claimed from app_config rows', () => {
    const rows = [
      { key: 'founders_cap', value: 30 },
      { key: 'founders_enabled', value: true },
      { key: 'trial_days', value: 14 },
    ];
    expect(parseFoundersStatus(rows, 4)).toEqual({ cap: 30, claimed: 4, enabled: true });
  });

  it('falls back to FOUNDERS_CAP and disabled when rows are missing or invalid', () => {
    expect(parseFoundersStatus([], 0)).toEqual({ cap: FOUNDERS_CAP, claimed: 0, enabled: false });
    expect(
      parseFoundersStatus([{ key: 'founders_cap', value: 'x' }, { key: 'founders_enabled', value: 'true' }], -2),
    ).toEqual({ cap: FOUNDERS_CAP, claimed: 0, enabled: false });
  });

  it('computes remaining seats without going negative', () => {
    expect(foundersRemaining({ cap: 25, claimed: 7, enabled: true })).toBe(18);
    expect(foundersRemaining({ cap: 25, claimed: 30, enabled: true })).toBe(0);
  });

  it('validates the public payload shape', () => {
    expect(foundersStatusSchema.safeParse({ cap: 25, claimed: 1, enabled: true }).success).toBe(true);
    expect(foundersStatusSchema.safeParse({ cap: -1, claimed: 1, enabled: true }).success).toBe(false);
  });
});

describe('proPremium', () => {
  it('is the Pro minus Plus price for each billing interval', () => {
    expect(proPremium('monthly')).toBe(1);
    expect(proPremium('semiannual')).toBe(3);
    expect(proPremium('annual')).toBe(5);
  });

  it('keeps the pricing rule: Plus→Pro costs at most 5 € more per year', () => {
    expect(proAnnualPremium()).toBeLessThanOrEqual(5);
  });

  it('returns 0 when a paid plan or its price is missing', () => {
    expect(proPremium('monthly', [PLANS[0], PLANS[2]])).toBe(0);
  });
});

describe('founder offer copy', () => {
  it('agrees in number with the remaining slots', () => {
    expect(remainingSlotsLabel(1)).toBe('queda 1 plaza');
    expect(remainingSlotsLabel(19)).toBe('quedan 19 plazas');
  });

  it('points to the page where the first whisper is written', () => {
    expect(FIRST_WHISPER_PATH).toBe('/create');
  });
});
