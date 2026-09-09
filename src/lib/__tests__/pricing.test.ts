import { describe, it, expect } from 'vitest';
import { PLANS, formatPrice, monthlyEquivalent, TRIAL_DAYS, FOUNDERS_CAP } from '../pricing';

describe('PLANS', () => {
  it('defines exactly free, plus and pro in that order', () => {
    expect(PLANS.map((p) => p.code)).toEqual(['free', 'plus', 'pro']);
  });

  it('free plan has no price', () => {
    expect(PLANS[0].price).toBeNull();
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
