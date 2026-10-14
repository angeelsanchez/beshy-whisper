import { describe, it, expect, vi, beforeEach } from 'vitest';

const { db, mockTrack, mockGrant, mockLogger } = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  mockTrack: vi.fn(),
  mockGrant: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: (table: string) => db.current.from(table) },
}));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/referral-rewards', () => ({ grantReferralReward: mockGrant }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import { signReferralCookie } from '@/lib/referral-cookie';
import {
  attributeReferralOnActivation,
  isReferralCodeUsable,
  getAffiliateCheckoutInfo,
  markReferralConverted,
  recordAffiliateCommission,
  applyCommissionClawback,
} from '../referrals';

const SECRET = 'referral-test-secret-0123456789abcdef';
const NOW = new Date('2026-09-23T12:00:00Z');
const USER = 'user-new';
const REFERRER = 'user-referrer';

const userCode = { code: 'AMIGO-ABC123', owner_type: 'user', affiliate_id: null, user_id: REFERRER, is_active: true, stripe_promotion_code_id: null };
const affiliateCode = { code: 'LUCIA10', owner_type: 'affiliate', affiliate_id: 'aff-1', user_id: null, is_active: true, stripe_promotion_code_id: 'promo_1' };
const affiliate = { id: 'aff-1', user_id: 'user-lucia', name: 'Lucía', commission_pct: '10.00', status: 'active' };

async function cookieFor(code: string): Promise<string> {
  return signReferralCookie(code, SECRET, NOW);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.current = createSupabaseChainMock();
  process.env.NEXTAUTH_SECRET = SECRET;
});

describe('attributeReferralOnActivation', () => {
  it('returns no_cookie without a valid cookie', async () => {
    expect(await attributeReferralOnActivation(USER, undefined, NOW)).toBe('no_cookie');
    expect(await attributeReferralOnActivation(USER, 'garbage', NOW)).toBe('no_cookie');
  });

  it('attributes a user code and grants the referrer reward', async () => {
    db.current.queue('referral_codes', { data: userCode });
    db.current.queue('referrals', { data: { id: 'ref-1' } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('AMIGO-ABC123'), NOW)).toBe('attributed');
    expect(mockTrack).toHaveBeenCalledWith(USER, 'referral_attributed', { code: 'AMIGO-ABC123', ownerType: 'user' });
    expect(mockGrant).toHaveBeenCalledWith(REFERRER, 'ref-1', NOW);
  });

  it('attributes an affiliate code without a user reward', async () => {
    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: affiliate });
    db.current.queue('referrals', { data: { id: 'ref-2' } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('LUCIA10'), NOW)).toBe('attributed');
    expect(mockGrant).not.toHaveBeenCalled();
  });

  it('blocks self-referral for users and affiliates', async () => {
    db.current.queue('referral_codes', { data: userCode });
    expect(await attributeReferralOnActivation(REFERRER, await cookieFor('AMIGO-ABC123'), NOW)).toBe('self_referral');

    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: affiliate });
    expect(await attributeReferralOnActivation('user-lucia', await cookieFor('LUCIA10'), NOW)).toBe('self_referral');
  });

  it('rejects unknown, inactive or paused codes', async () => {
    db.current.queue('referral_codes', { data: null });
    expect(await attributeReferralOnActivation(USER, await cookieFor('NOPE1'), NOW)).toBe('invalid_code');

    db.current.queue('referral_codes', { data: { ...userCode, is_active: false } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('AMIGO-ABC123'), NOW)).toBe('invalid_code');

    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: { ...affiliate, status: 'paused' } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('LUCIA10'), NOW)).toBe('invalid_code');

    db.current.queue('referral_codes', { data: null, error: { message: 'db' } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('LUCIA10'), NOW)).toBe('invalid_code');
    expect(mockLogger.error).toHaveBeenCalledWith('Error fetching referral code', expect.any(Object));
  });

  it('only attributes a user once', async () => {
    db.current.queue('referral_codes', { data: userCode });
    db.current.queue('referrals', { data: null, error: { code: '23505', message: 'dup' } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('AMIGO-ABC123'), NOW)).toBe('already_referred');
    expect(mockGrant).not.toHaveBeenCalled();
  });

  it('reports other insert errors', async () => {
    db.current.queue('referral_codes', { data: userCode });
    db.current.queue('referrals', { data: null, error: { code: '500', message: 'boom' } });
    expect(await attributeReferralOnActivation(USER, await cookieFor('AMIGO-ABC123'), NOW)).toBe('error');
  });

  it('falls back to an empty secret when NEXTAUTH_SECRET is missing', async () => {
    const cookie = await cookieFor('AMIGO-ABC123');
    delete process.env.NEXTAUTH_SECRET;
    expect(await attributeReferralOnActivation(USER, cookie, NOW)).toBe('no_cookie');
  });
});

describe('isReferralCodeUsable', () => {
  it('reflects the owner resolution', async () => {
    db.current.queue('referral_codes', { data: userCode });
    expect(await isReferralCodeUsable('AMIGO-ABC123')).toBe(true);
    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: null, error: { message: 'db' } });
    expect(await isReferralCodeUsable('LUCIA10')).toBe(false);
    db.current.queue('referral_codes', { data: { ...affiliateCode, affiliate_id: null } });
    expect(await isReferralCodeUsable('LUCIA10')).toBe(false);
  });
});

describe('getAffiliateCheckoutInfo', () => {
  it('returns the affiliate code and promotion code', async () => {
    db.current.queue('referrals', { data: { code: 'LUCIA10' } });
    db.current.queue('referral_codes', { data: affiliateCode });
    expect(await getAffiliateCheckoutInfo(USER)).toEqual({ code: 'LUCIA10', promotionCodeId: 'promo_1' });
  });

  it('ignores users without referral, user codes and errors', async () => {
    db.current.queue('referrals', { data: null });
    expect(await getAffiliateCheckoutInfo(USER)).toBeNull();

    db.current.queue('referrals', { data: { code: 'AMIGO-ABC123' } });
    db.current.queue('referral_codes', { data: userCode });
    expect(await getAffiliateCheckoutInfo(USER)).toBeNull();

    db.current.queue('referrals', { data: null, error: { message: 'db' } });
    expect(await getAffiliateCheckoutInfo(USER)).toBeNull();
  });
});

describe('markReferralConverted', () => {
  it('updates only the first conversion', async () => {
    db.current.queue('referrals', { error: null });
    await markReferralConverted(USER, 'sub_1', NOW);
    const isCall = db.current.calls.find(c => c.method === 'is');
    expect(isCall?.args).toEqual(['converted_at', null]);
  });

  it('logs and throws on error so the webhook is retried', async () => {
    db.current.queue('referrals', { error: { message: 'db' } });
    await expect(markReferralConverted(USER, 'sub_1')).rejects.toThrow('Error marking referral converted');
    expect(mockLogger.error).toHaveBeenCalledWith('Error marking referral converted', expect.any(Object));
  });
});

describe('recordAffiliateCommission', () => {
  const input = { invoiceId: 'in_1', subscriptionId: 'sub_1', netAmountCents: 4132, currency: 'eur', paidAt: NOW };
  const referral = { id: 'ref-2', code: 'LUCIA10', attributed_at: '2026-09-01T00:00:00Z', converted_at: '2026-09-10T00:00:00Z', stripe_subscription_id: 'sub_1' };

  it('records 10% of the net amount for the period', async () => {
    db.current.queue('referrals', { data: referral });
    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: affiliate });
    db.current.queue('affiliate_commissions', { error: null });
    expect(await recordAffiliateCommission(input)).toBe('recorded');
    const insert = db.current.calls.find(c => c.table === 'affiliate_commissions' && c.method === 'insert');
    expect(insert?.args[0]).toEqual(expect.objectContaining({ commission_cents: 413, period: '2026-09', stripe_invoice_id: 'in_1' }));
  });

  it('skips non-affiliate subscriptions', async () => {
    db.current.queue('referrals', { data: null });
    expect(await recordAffiliateCommission(input)).toBe('not_affiliate');

    db.current.queue('referrals', { data: referral });
    db.current.queue('referral_codes', { data: userCode });
    expect(await recordAffiliateCommission(input)).toBe('not_affiliate');

    db.current.queue('referrals', { data: referral });
    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: null });
    expect(await recordAffiliateCommission(input)).toBe('not_affiliate');
  });

  it('throws on lookup errors instead of treating them as non-affiliate', async () => {
    db.current.queue('referrals', { data: null, error: { message: 'db' } });
    await expect(recordAffiliateCommission(input)).rejects.toThrow('Error fetching referral for commission');

    db.current.queue('referrals', { data: referral });
    db.current.queue('referral_codes', { data: null, error: { message: 'db' } });
    await expect(recordAffiliateCommission(input)).rejects.toThrow('Error fetching referral code');

    db.current.queue('referrals', { data: referral });
    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: null, error: { message: 'db' } });
    await expect(recordAffiliateCommission(input)).rejects.toThrow('Error fetching affiliate');
  });

  describe('invoice.paid before checkout.session.completed', () => {
    const unlinked = { ...referral, converted_at: null, stripe_subscription_id: null };
    const early = { ...input, referredUserId: USER };

    it('finds the referral by the referred user, links it and records the commission', async () => {
      db.current.queue('referrals', { data: null }, { data: unlinked }, { error: null });
      db.current.queue('referral_codes', { data: affiliateCode });
      db.current.queue('affiliates', { data: affiliate });
      db.current.queue('affiliate_commissions', { error: null });

      expect(await recordAffiliateCommission(early)).toBe('recorded');

      const lookups = db.current.calls.filter(c => c.table === 'referrals' && c.method === 'eq').map(c => c.args);
      expect(lookups).toEqual([['stripe_subscription_id', 'sub_1'], ['referred_user_id', USER], ['referred_user_id', USER]]);
      const link = db.current.calls.find(c => c.table === 'referrals' && c.method === 'update');
      expect(link?.args[0]).toEqual({ converted_at: NOW.toISOString(), stripe_subscription_id: 'sub_1' });
      const insert = db.current.calls.find(c => c.table === 'affiliate_commissions' && c.method === 'insert');
      expect(insert?.args[0]).toEqual(expect.objectContaining({ referral_id: 'ref-2', stripe_invoice_id: 'in_1' }));
    });

    it('does not pay when the referral belongs to another subscription or does not exist', async () => {
      db.current.queue('referrals', { data: null }, { data: { ...unlinked, stripe_subscription_id: 'sub_old' } });
      expect(await recordAffiliateCommission(early)).toBe('not_affiliate');

      db.current.queue('referrals', { data: null }, { data: null });
      expect(await recordAffiliateCommission(early)).toBe('not_affiliate');
      expect(db.current.calls.some(c => c.method === 'update')).toBe(false);
    });

    it('does not look up by user when no user id is known', async () => {
      db.current.queue('referrals', { data: null });
      expect(await recordAffiliateCommission({ ...input, referredUserId: null })).toBe('not_affiliate');
      expect(db.current.calls.filter(c => c.table === 'referrals' && c.method === 'eq')).toHaveLength(1);
    });
  });

  it('stops paying after 12 months, using attribution date if never converted', async () => {
    db.current.queue('referrals', { data: { ...referral, converted_at: null, attributed_at: '2025-01-01T00:00:00Z' } });
    db.current.queue('referral_codes', { data: affiliateCode });
    db.current.queue('affiliates', { data: affiliate });
    expect(await recordAffiliateCommission(input)).toBe('outside_window');
  });

  it('is idempotent per invoice and throws on other insert errors', async () => {
    const queueUpTo = (error: unknown): void => {
      db.current.queue('referrals', { data: referral });
      db.current.queue('referral_codes', { data: affiliateCode });
      db.current.queue('affiliates', { data: affiliate });
      db.current.queue('affiliate_commissions', { error });
    };
    queueUpTo({ code: '23505', message: 'dup' });
    expect(await recordAffiliateCommission(input)).toBe('duplicate');

    queueUpTo({ code: 'x', message: 'boom' });
    await expect(recordAffiliateCommission(input)).rejects.toThrow('Error recording affiliate commission');
  });
});

describe('applyCommissionClawback', () => {
  it('stores a proportional clawback', async () => {
    db.current.queue('affiliate_commissions', { data: { id: 'c1', commission_cents: 400 } }, { error: null });
    expect(await applyCommissionClawback({ invoiceId: 'in_1', refundedCents: 2500, chargedCents: 5000 })).toBe(true);
    const update = db.current.calls.find(c => c.method === 'update');
    expect(update?.args[0]).toEqual(expect.objectContaining({ clawback_cents: 200 }));
  });

  it('returns false when there is no commission', async () => {
    db.current.queue('affiliate_commissions', { data: null });
    expect(await applyCommissionClawback({ invoiceId: 'in_x', refundedCents: 1, chargedCents: 1 })).toBe(false);
  });

  it('throws on DB errors so the webhook is retried', async () => {
    db.current.queue('affiliate_commissions', { data: null, error: { message: 'db' } });
    await expect(applyCommissionClawback({ invoiceId: 'in_x', refundedCents: 1, chargedCents: 1 })).rejects.toThrow(
      'Error fetching commission for clawback'
    );

    db.current.queue('affiliate_commissions', { data: { id: 'c1', commission_cents: 400 } }, { error: { message: 'db' } });
    await expect(applyCommissionClawback({ invoiceId: 'in_1', refundedCents: 1, chargedCents: 1 })).rejects.toThrow(
      'Error applying commission clawback'
    );
  });
});
