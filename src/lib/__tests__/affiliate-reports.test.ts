import { describe, it, expect, vi, beforeEach } from 'vitest';

const { db, mockLogger } = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: (t: string) => db.current.from(t) } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import {
  ensureUserReferralCode,
  getUserReferralSummary,
  getAffiliateDashboard,
  listAffiliatesForAdmin,
  getCommissionReportRows,
  createAffiliate,
} from '../affiliate-reports';

const NOW = new Date('2026-09-23T12:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
  db.current = createSupabaseChainMock();
});

describe('ensureUserReferralCode', () => {
  it('returns an existing code', async () => {
    db.current.queue('referral_codes', { data: { code: 'AMIGO-AAAAAA' } });
    expect(await ensureUserReferralCode('u')).toBe('AMIGO-AAAAAA');
  });

  it('creates a new code when none exists', async () => {
    db.current.queue('referral_codes', { data: null }, { error: null });
    const code = await ensureUserReferralCode('u');
    expect(code).toMatch(/^AMIGO-[A-Z0-9]{6}$/);
  });

  it('retries on collisions and picks up a raced code', async () => {
    db.current.queue(
      'referral_codes',
      { data: null },
      { error: { code: '23505', message: 'dup' } },
      { data: null },
      { error: { code: '23505', message: 'dup' } },
      { data: { code: 'AMIGO-RACED1' } },
    );
    expect(await ensureUserReferralCode('u')).toBe('AMIGO-RACED1');
  });

  it('gives up after repeated collisions or on other errors', async () => {
    db.current.queue('referral_codes', { data: null },
      { error: { code: '23505', message: 'dup' } }, { data: null },
      { error: { code: '23505', message: 'dup' } }, { data: null },
      { error: { code: '23505', message: 'dup' } }, { data: null });
    expect(await ensureUserReferralCode('u')).toBeNull();

    db.current.queue('referral_codes', { data: null }, { error: { code: 'x', message: 'boom' } });
    expect(await ensureUserReferralCode('u')).toBeNull();

    db.current.queue('referral_codes', { data: null, error: { message: 'select' } }, { error: { code: 'x', message: 'boom' } });
    expect(await ensureUserReferralCode('u')).toBeNull();
    expect(mockLogger.error).toHaveBeenCalledWith('Error fetching user referral code', expect.any(Object));
  });
});

describe('getUserReferralSummary', () => {
  it('summarises invites and rewards', async () => {
    db.current.queue('referral_codes', { data: { code: 'AMIGO-AAAAAA' } });
    db.current.queue('referrals', { count: 2 });
    db.current.queue('referral_rewards', { count: 2 }, { data: { ends_at: '2026-11-01T00:00:00Z' } });
    expect(await getUserReferralSummary('u', NOW)).toEqual({
      inviteCode: 'AMIGO-AAAAAA',
      invitedActivated: 2,
      rewardsThisYear: 2,
      rewardsCap: 6,
      rewardActiveUntil: '2026-11-01T00:00:00Z',
    });
  });

  it('handles users without code or rewards', async () => {
    db.current.queue('referral_codes', { data: null });
    db.current.queue('referral_rewards', { count: null }, { data: null });
    const summary = await getUserReferralSummary('u');
    expect(summary).toEqual(expect.objectContaining({ inviteCode: null, invitedActivated: 0, rewardsThisYear: 0, rewardActiveUntil: null }));
  });
});

describe('getAffiliateDashboard', () => {
  it('returns null for non-affiliates and on errors', async () => {
    db.current.queue('affiliates', { data: null });
    expect(await getAffiliateDashboard('u')).toBeNull();
    db.current.queue('affiliates', { data: null, error: { message: 'db' } });
    expect(await getAffiliateDashboard('u')).toBeNull();
  });

  it('returns an empty dashboard when the affiliate has no codes', async () => {
    db.current.queue('affiliates', { data: { id: 'a1', name: 'Lucía', commission_pct: '10.00' } });
    db.current.queue('referral_codes', { data: null });
    expect(await getAffiliateDashboard('u')).toEqual(expect.objectContaining({ codes: [], clicks: 0, commissions: [] }));
  });

  it('aggregates clicks, activations, conversions and commissions per month', async () => {
    db.current.queue('affiliates', { data: { id: 'a1', name: 'Lucía', commission_pct: '10.00' } });
    db.current.queue('referral_codes', { data: [{ code: 'LUCIA10' }] });
    db.current.queue('product_events', { count: 12 });
    db.current.queue('referrals', { data: [{ converted_at: '2026-09-10' }, { converted_at: null }] });
    db.current.queue('affiliate_commissions', {
      data: [
        { period: '2026-08', commission_cents: 100, clawback_cents: 0 },
        { period: '2026-09', commission_cents: 400, clawback_cents: 100 },
        { period: '2026-09', commission_cents: 400, clawback_cents: 0 },
      ],
    });
    const dashboard = await getAffiliateDashboard('u');
    expect(dashboard).toEqual({
      name: 'Lucía',
      commissionPct: 10,
      codes: ['LUCIA10'],
      clicks: 12,
      activations: 2,
      conversions: 1,
      commissions: [
        { period: '2026-09', commissionCents: 800, clawbackCents: 100 },
        { period: '2026-08', commissionCents: 100, clawbackCents: 0 },
      ],
    });
  });

  it('tolerates null counts and data', async () => {
    db.current.queue('affiliates', { data: { id: 'a1', name: 'Lucía', commission_pct: 10 } });
    db.current.queue('referral_codes', { data: [{ code: 'LUCIA10' }] });
    db.current.queue('product_events', { count: null });
    db.current.queue('referrals', { data: null });
    db.current.queue('affiliate_commissions', { data: null });
    expect(await getAffiliateDashboard('u')).toEqual(expect.objectContaining({ clicks: 0, activations: 0, commissions: [] }));
  });
});

describe('listAffiliatesForAdmin', () => {
  it('joins codes, referrals and period commissions', async () => {
    db.current.queue('affiliates', { data: [
      { id: 'a1', name: 'Lucía', email: 'l@x.es', commission_pct: '10.00', status: 'active' },
      { id: 'a2', name: 'Pablo', email: null, commission_pct: '12.5', status: 'paused' },
    ] });
    db.current.queue('referral_codes', { data: [{ code: 'LUCIA10', affiliate_id: 'a1' }] });
    db.current.queue('affiliate_commissions', { data: [{ affiliate_id: 'a1', commission_cents: 400, clawback_cents: 50 }] });
    db.current.queue('referrals', { data: [{ code: 'LUCIA10', converted_at: 'x' }, { code: 'LUCIA10', converted_at: null }] });

    const rows = await listAffiliatesForAdmin('2026-09');
    expect(rows?.[0]).toEqual({
      id: 'a1', name: 'Lucía', email: 'l@x.es', commissionPct: 10, status: 'active', codes: ['LUCIA10'],
      activations: 2, conversions: 1, periodCommissionCents: 400, periodClawbackCents: 50,
    });
    expect(rows?.[1]).toEqual(expect.objectContaining({ name: 'Pablo', email: null, codes: [], activations: 0 }));
  });

  it('skips the referrals query without codes and handles null data', async () => {
    db.current.queue('affiliates', { data: null });
    db.current.queue('referral_codes', { data: null });
    db.current.queue('affiliate_commissions', { data: null });
    expect(await listAffiliatesForAdmin('2026-09')).toEqual([]);
  });

  it('returns null on errors', async () => {
    db.current.queue('affiliates', { data: null, error: { message: 'a' } });
    expect(await listAffiliatesForAdmin('2026-09')).toBeNull();
    db.current.queue('referral_codes', { data: null, error: { message: 'c' } });
    expect(await listAffiliatesForAdmin('2026-09')).toBeNull();
    db.current.queue('affiliate_commissions', { data: null, error: { message: 'm' } });
    expect(await listAffiliatesForAdmin('2026-09')).toBeNull();
  });
});

describe('getCommissionReportRows', () => {
  it('maps commissions with affiliate names', async () => {
    db.current.queue('affiliate_commissions', { data: [
      { affiliate_id: 'a1', stripe_invoice_id: 'in_1', period: '2026-09', net_amount_cents: 4131, commission_cents: 413, clawback_cents: 0 },
      { affiliate_id: 'gone', stripe_invoice_id: 'in_2', period: '2026-09', net_amount_cents: 100, commission_cents: 10, clawback_cents: 10 },
    ] });
    db.current.queue('affiliates', { data: [{ id: 'a1', name: 'Lucía' }] });
    const rows = await getCommissionReportRows('2026-09');
    expect(rows?.[0].affiliateName).toBe('Lucía');
    expect(rows?.[1].affiliateName).toBe('gone');
  });

  it('handles empty data and errors', async () => {
    db.current.queue('affiliate_commissions', { data: null });
    db.current.queue('affiliates', { data: null });
    expect(await getCommissionReportRows('2026-09')).toEqual([]);
    db.current.queue('affiliate_commissions', { data: null, error: { message: 'x' } });
    expect(await getCommissionReportRows('2026-09')).toBeNull();
    db.current.queue('affiliates', { data: null, error: { message: 'y' } });
    expect(await getCommissionReportRows('2026-09')).toBeNull();
  });
});

describe('createAffiliate', () => {
  const input = { name: 'Lucía', code: 'LUCIA10', commissionPct: 10, isBusiness: true as const };

  it('creates the affiliate and its code', async () => {
    db.current.queue('affiliates', { data: { id: 'a1' } });
    db.current.queue('referral_codes', { error: null });
    expect(await createAffiliate({ ...input, email: 'l@x.es', userId: 'u1', stripePromotionCodeId: 'promo_1' })).toEqual({ id: 'a1' });
  });

  it('rolls back when the code is taken or fails', async () => {
    db.current.queue('affiliates', { data: { id: 'a1' } }, { error: null });
    db.current.queue('referral_codes', { error: { code: '23505', message: 'dup' } });
    expect(await createAffiliate(input)).toBe('code_taken');
    expect(db.current.calls.some(c => c.table === 'affiliates' && c.method === 'delete')).toBe(true);

    db.current.queue('affiliates', { data: { id: 'a2' } }, { error: null });
    db.current.queue('referral_codes', { error: { code: 'x', message: 'boom' } });
    expect(await createAffiliate(input)).toBe('error');
  });

  it('returns error when the affiliate insert fails', async () => {
    db.current.queue('affiliates', { data: null, error: { message: 'boom' } });
    expect(await createAffiliate(input)).toBe('error');
  });
});
