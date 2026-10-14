import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { grantReferralReward } from '@/lib/referral-rewards';
import { verifyReferralCookie } from '@/lib/referral-cookie';
import {
  computeClawbackCents,
  computeCommissionCents,
  isWithinCommissionWindow,
  periodKey,
} from '@/utils/referral-helpers';

const UNIQUE_VIOLATION = '23505';

interface ReferralCodeRow {
  readonly code: string;
  readonly owner_type: 'affiliate' | 'user';
  readonly affiliate_id: string | null;
  readonly user_id: string | null;
  readonly is_active: boolean;
  readonly stripe_promotion_code_id: string | null;
}

interface AffiliateRow {
  readonly id: string;
  readonly user_id: string | null;
  readonly name: string;
  readonly commission_pct: number | string;
  readonly status: 'active' | 'paused';
}

/**
 * Billing paths (Stripe webhook) pass `strict` so a DB failure throws and the
 * webhook answers 500 for Stripe to retry, instead of being read as "no row".
 */
async function getReferralCode(code: string, strict = false): Promise<ReferralCodeRow | null> {
  const { data, error } = await supabaseAdmin
    .from('referral_codes')
    .select('code, owner_type, affiliate_id, user_id, is_active, stripe_promotion_code_id')
    .eq('code', code)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching referral code', { detail: error.message });
    if (strict) throw new Error('Error fetching referral code');
    return null;
  }
  return (data as ReferralCodeRow | null) ?? null;
}

async function getAffiliate(affiliateId: string, strict = false): Promise<AffiliateRow | null> {
  const { data, error } = await supabaseAdmin
    .from('affiliates')
    .select('id, user_id, name, commission_pct, status')
    .eq('id', affiliateId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching affiliate', { affiliateId, detail: error.message });
    if (strict) throw new Error('Error fetching affiliate');
    return null;
  }
  return (data as AffiliateRow | null) ?? null;
}

export type AttributionResult =
  | 'attributed'
  | 'no_cookie'
  | 'invalid_code'
  | 'self_referral'
  | 'already_referred'
  | 'error';

interface ResolvedOwner {
  readonly row: ReferralCodeRow;
  readonly ownerUserId: string | null;
}

async function resolveCodeOwner(code: string): Promise<ResolvedOwner | null> {
  const row = await getReferralCode(code);
  if (!row || !row.is_active) return null;

  if (row.owner_type === 'user') {
    return { row, ownerUserId: row.user_id };
  }

  const affiliate = row.affiliate_id ? await getAffiliate(row.affiliate_id) : null;
  if (!affiliate || affiliate.status !== 'active') return null;
  return { row, ownerUserId: affiliate.user_id };
}

export async function isReferralCodeUsable(code: string): Promise<boolean> {
  return (await resolveCodeOwner(code)) !== null;
}

/**
 * Called only when a user activates (first whisper). Attribution at activation,
 * not signup, so deal-hunters who register and leave are never counted.
 */
export async function attributeReferralOnActivation(
  userId: string,
  cookieValue: string | undefined,
  now: Date = new Date()
): Promise<AttributionResult> {
  const code = await verifyReferralCookie(cookieValue, process.env.NEXTAUTH_SECRET ?? '', now);
  if (!code) return 'no_cookie';

  const owner = await resolveCodeOwner(code);
  if (!owner) return 'invalid_code';
  if (owner.ownerUserId === userId) return 'self_referral';

  const { data: referral, error } = await supabaseAdmin
    .from('referrals')
    .insert({ code, referred_user_id: userId, attributed_at: now.toISOString() })
    .select('id')
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) return 'already_referred';
    logger.error('Error inserting referral', { userId, detail: error.message });
    return 'error';
  }

  await track(userId, 'referral_attributed', { code, ownerType: owner.row.owner_type });

  if (owner.row.owner_type === 'user' && owner.ownerUserId) {
    await grantReferralReward(owner.ownerUserId, String(referral.id), now);
  }

  return 'attributed';
}

export interface AffiliateCheckoutInfo {
  readonly code: string;
  readonly promotionCodeId: string | null;
}

export async function getAffiliateCheckoutInfo(userId: string): Promise<AffiliateCheckoutInfo | null> {
  const { data: referral, error } = await supabaseAdmin
    .from('referrals')
    .select('code')
    .eq('referred_user_id', userId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching referral for checkout', { userId, detail: error.message });
    return null;
  }
  if (!referral) return null;

  const row = await getReferralCode(String(referral.code));
  if (!row || row.owner_type !== 'affiliate' || !row.is_active) return null;
  return { code: row.code, promotionCodeId: row.stripe_promotion_code_id };
}

/** Throws on DB failure so the Stripe webhook is retried. */
export async function markReferralConverted(userId: string, subscriptionId: string, now: Date = new Date()): Promise<void> {
  const { error } = await supabaseAdmin
    .from('referrals')
    .update({ converted_at: now.toISOString(), stripe_subscription_id: subscriptionId })
    .eq('referred_user_id', userId)
    .is('converted_at', null);

  if (error) {
    logger.error('Error marking referral converted', { userId, detail: error.message });
    throw new Error('Error marking referral converted');
  }
}

export interface InvoicePaidInput {
  readonly invoiceId: string;
  readonly subscriptionId: string;
  readonly netAmountCents: number;
  readonly currency: string;
  readonly paidAt: Date;
  /** Subscriber's user id (subscription metadata), to find the referral before checkout marks it converted. */
  readonly referredUserId?: string | null;
}

/** 'error' is kept for type compatibility; DB failures now throw instead. */
export type CommissionResult = 'recorded' | 'not_affiliate' | 'outside_window' | 'duplicate' | 'error';

interface ReferralForCommission {
  readonly id: string;
  readonly code: string;
  readonly attributed_at: string;
  readonly converted_at: string | null;
  readonly stripe_subscription_id: string | null;
}

const REFERRAL_COMMISSION_COLUMNS = 'id, code, attributed_at, converted_at, stripe_subscription_id';

async function getReferralBy(column: 'stripe_subscription_id' | 'referred_user_id', value: string): Promise<ReferralForCommission | null> {
  const { data, error } = await supabaseAdmin
    .from('referrals')
    .select(REFERRAL_COMMISSION_COLUMNS)
    .eq(column, value)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching referral for commission', { column, detail: error.message });
    throw new Error('Error fetching referral for commission');
  }
  return (data as ReferralForCommission | null) ?? null;
}

/**
 * `invoice.paid` can arrive before `checkout.session.completed`, when the
 * referral is not yet linked to the subscription: fall back to the referred
 * user and link it here (converted at the payment date).
 */
async function findReferralForInvoice(input: InvoicePaidInput): Promise<ReferralForCommission | null> {
  const linked = await getReferralBy('stripe_subscription_id', input.subscriptionId);
  if (linked || !input.referredUserId) return linked;

  const byUser = await getReferralBy('referred_user_id', input.referredUserId);
  if (!byUser || byUser.stripe_subscription_id) return null;

  await markReferralConverted(input.referredUserId, input.subscriptionId, input.paidAt);
  return {
    ...byUser,
    converted_at: byUser.converted_at ?? input.paidAt.toISOString(),
    stripe_subscription_id: input.subscriptionId,
  };
}

/**
 * 10% (or the affiliate's rate) of the invoice amount excluding VAT, for the
 * first 12 months of each referred subscription. Idempotent per invoice.
 * Throws on DB failures so the Stripe webhook is retried.
 */
export async function recordAffiliateCommission(input: InvoicePaidInput): Promise<CommissionResult> {
  const referral = await findReferralForInvoice(input);
  if (!referral) return 'not_affiliate';

  const codeRow = await getReferralCode(referral.code, true);
  if (!codeRow || codeRow.owner_type !== 'affiliate' || !codeRow.affiliate_id) return 'not_affiliate';

  const affiliate = await getAffiliate(codeRow.affiliate_id, true);
  if (!affiliate) return 'not_affiliate';

  const windowStart = new Date(referral.converted_at ?? referral.attributed_at);
  if (!isWithinCommissionWindow(windowStart, input.paidAt)) return 'outside_window';

  const commissionCents = computeCommissionCents(input.netAmountCents, Number(affiliate.commission_pct));
  const { error } = await supabaseAdmin.from('affiliate_commissions').insert({
    affiliate_id: affiliate.id,
    referral_id: referral.id,
    stripe_invoice_id: input.invoiceId,
    net_amount_cents: input.netAmountCents,
    commission_cents: commissionCents,
    currency: input.currency,
    period: periodKey(input.paidAt),
  });

  if (error) {
    if (error.code === UNIQUE_VIOLATION) return 'duplicate';
    logger.error('Error recording affiliate commission', { invoiceId: input.invoiceId, detail: error.message });
    throw new Error('Error recording affiliate commission');
  }
  return 'recorded';
}

export interface ClawbackInput {
  readonly invoiceId: string;
  readonly refundedCents: number;
  readonly chargedCents: number;
}

/**
 * Recomputed from the charge's cumulative refund, so replays are harmless.
 * Returns false when the invoice earned no commission; throws on DB failures
 * so the Stripe webhook is retried.
 */
export async function applyCommissionClawback(input: ClawbackInput): Promise<boolean> {
  const { data: commission, error } = await supabaseAdmin
    .from('affiliate_commissions')
    .select('id, commission_cents')
    .eq('stripe_invoice_id', input.invoiceId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching commission for clawback', { invoiceId: input.invoiceId, detail: error.message });
    throw new Error('Error fetching commission for clawback');
  }
  if (!commission) return false;

  const clawbackCents = computeClawbackCents(Number(commission.commission_cents), input.refundedCents, input.chargedCents);
  const { error: updateError } = await supabaseAdmin
    .from('affiliate_commissions')
    .update({ clawback_cents: clawbackCents, updated_at: new Date().toISOString() })
    .eq('id', commission.id);

  if (updateError) {
    logger.error('Error applying commission clawback', { invoiceId: input.invoiceId, detail: updateError.message });
    throw new Error('Error applying commission clawback');
  }
  return true;
}
