import { describe, it, expect } from 'vitest';
import { captureReferralSchema, createAffiliateSchema, affiliateReportQuerySchema } from '../referrals';

describe('referral schemas', () => {
  it('validates capture payloads', () => {
    expect(captureReferralSchema.safeParse({ code: 'LUCIA10' }).success).toBe(true);
    expect(captureReferralSchema.safeParse({ code: '' }).success).toBe(false);
  });

  it('normalises and validates affiliates', () => {
    const parsed = createAffiliateSchema.safeParse({ name: '  Lucía ', code: ' lucia10 ', isBusiness: true });
    expect(parsed.success && parsed.data).toEqual(expect.objectContaining({ name: 'Lucía', code: 'LUCIA10', commissionPct: 10 }));
    expect(createAffiliateSchema.safeParse({ name: 'L', code: 'LUCIA10', isBusiness: true }).success).toBe(false);
    expect(createAffiliateSchema.safeParse({ name: 'Lucía', code: 'LU', isBusiness: true }).success).toBe(false);
    expect(createAffiliateSchema.safeParse({ name: 'Lucía', code: 'LUCIA10', commissionPct: 80, isBusiness: true }).success).toBe(false);
  });

  it('validates report periods', () => {
    expect(affiliateReportQuerySchema.safeParse({ period: '2026-09' }).success).toBe(true);
    expect(affiliateReportQuerySchema.safeParse({ period: '2026-9' }).success).toBe(false);
    expect(affiliateReportQuerySchema.safeParse({ period: null }).success).toBe(false);
  });
});
