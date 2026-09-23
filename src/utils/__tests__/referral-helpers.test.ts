import { describe, it, expect } from 'vitest';
import {
  normalizeReferralCode,
  computeCommissionCents,
  computeClawbackCents,
  addMonths,
  isWithinCommissionWindow,
  periodKey,
  nextRewardWindow,
  generateUserReferralCode,
  buildCommissionCsv,
  REFERRAL_CODE_REGEX,
} from '../referral-helpers';

describe('normalizeReferralCode', () => {
  it('uppercases and trims valid codes', () => {
    expect(normalizeReferralCode('  lucia10 ')).toBe('LUCIA10');
  });

  it('rejects invalid values', () => {
    expect(normalizeReferralCode('ab')).toBeNull();
    expect(normalizeReferralCode('con espacio')).toBeNull();
    expect(normalizeReferralCode('<script>')).toBeNull();
    expect(normalizeReferralCode(42)).toBeNull();
  });
});

describe('commission maths', () => {
  it('computes 10% of the net amount in cents', () => {
    expect(computeCommissionCents(4999, 10)).toBe(500);
    expect(computeCommissionCents(0, 10)).toBe(0);
    expect(computeCommissionCents(1000, 0)).toBe(0);
  });

  it('claws back proportionally and caps at the full commission', () => {
    expect(computeClawbackCents(500, 2500, 5000)).toBe(250);
    expect(computeClawbackCents(500, 9000, 5000)).toBe(500);
    expect(computeClawbackCents(500, 0, 5000)).toBe(0);
    expect(computeClawbackCents(0, 100, 5000)).toBe(0);
    expect(computeClawbackCents(500, 100, 0)).toBe(0);
  });
});

describe('dates', () => {
  it('adds months in UTC', () => {
    expect(addMonths(new Date('2026-01-15T00:00:00Z'), 1).toISOString()).toBe('2026-02-15T00:00:00.000Z');
  });

  it('limits commissions to the first 12 months', () => {
    const converted = new Date('2026-01-01T00:00:00Z');
    expect(isWithinCommissionWindow(converted, new Date('2026-06-01T00:00:00Z'))).toBe(true);
    expect(isWithinCommissionWindow(converted, new Date('2027-01-01T00:00:00Z'))).toBe(false);
    expect(isWithinCommissionWindow(converted, new Date('2025-12-31T00:00:00Z'))).toBe(false);
  });

  it('formats the period key', () => {
    expect(periodKey(new Date('2026-09-23T10:00:00Z'))).toBe('2026-09');
  });

  it('stacks rewards after the latest running one', () => {
    const now = new Date('2026-09-23T00:00:00Z');
    expect(nextRewardWindow(null, now)).toEqual({ startsAt: now, endsAt: new Date('2026-10-23T00:00:00Z') });
    const running = new Date('2026-10-10T00:00:00Z');
    expect(nextRewardWindow(running, now).startsAt).toEqual(running);
    const expired = new Date('2026-09-01T00:00:00Z');
    expect(nextRewardWindow(expired, now).startsAt).toEqual(now);
  });
});

describe('generateUserReferralCode', () => {
  it('produces a valid, prefixed code', () => {
    const code = generateUserReferralCode(new Uint8Array([0, 1, 2, 3, 250, 255]));
    expect(code.startsWith('AMIGO-')).toBe(true);
    expect(REFERRAL_CODE_REGEX.test(code)).toBe(true);
    expect(code).toHaveLength('AMIGO-'.length + 6);
  });
});

describe('buildCommissionCsv', () => {
  it('builds a header and escapes risky cells', () => {
    const csv = buildCommissionCsv([
      { affiliateName: 'Ana, "la influ"', invoiceId: 'in_1', period: '2026-09', netAmountCents: 4132, commissionCents: 413, clawbackCents: 100 },
      { affiliateName: '=HYPERLINK()', invoiceId: 'in_2', period: '2026-09', netAmountCents: 0, commissionCents: 0, clawbackCents: 0 },
    ]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('afiliado,factura_stripe,periodo,neto_eur,comision_eur,clawback_eur,a_pagar_eur');
    expect(lines[1]).toBe('"Ana, ""la influ""",in_1,2026-09,41.32,4.13,1.00,3.13');
    expect(lines[2].startsWith("'=HYPERLINK()")).toBe(true);
  });
});
