import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import {
  MAX_REFERRAL_REWARDS_PER_YEAR,
  generateUserReferralCode,
  type CommissionRow,
} from '@/utils/referral-helpers';
import type { CreateAffiliateInput } from '@/lib/schemas/referrals';

const UNIQUE_VIOLATION = '23505';
const MAX_CODE_ATTEMPTS = 3;
const CODE_RANDOM_BYTES = 6;
const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;

async function findUserCode(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from('referral_codes')
    .select('code')
    .eq('owner_type', 'user')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching user referral code', { userId, detail: error.message });
    return null;
  }
  return data ? String(data.code) : null;
}

export async function ensureUserReferralCode(userId: string): Promise<string | null> {
  const existing = await findUserCode(userId);
  if (existing) return existing;

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = generateUserReferralCode(crypto.getRandomValues(new Uint8Array(CODE_RANDOM_BYTES)));
    const { error } = await supabaseAdmin
      .from('referral_codes')
      .insert({ code, owner_type: 'user', user_id: userId });

    if (!error) return code;
    if (error.code !== UNIQUE_VIOLATION) {
      logger.error('Error creating user referral code', { userId, detail: error.message });
      return null;
    }
    const raced = await findUserCode(userId);
    if (raced) return raced;
  }
  return null;
}

export interface UserReferralSummary {
  readonly inviteCode: string | null;
  readonly invitedActivated: number;
  readonly rewardsThisYear: number;
  readonly rewardsCap: number;
  readonly rewardActiveUntil: string | null;
}

export async function getUserReferralSummary(userId: string, now: Date = new Date()): Promise<UserReferralSummary> {
  const inviteCode = await findUserCode(userId);
  const yearAgoIso = new Date(now.getTime() - MS_PER_YEAR).toISOString();

  const [invited, rewards, latest] = await Promise.all([
    inviteCode
      ? supabaseAdmin.from('referrals').select('id', { count: 'exact', head: true }).eq('code', inviteCode)
      : Promise.resolve({ count: 0 }),
    supabaseAdmin
      .from('referral_rewards')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', yearAgoIso),
    supabaseAdmin
      .from('referral_rewards')
      .select('ends_at')
      .eq('user_id', userId)
      .gt('ends_at', now.toISOString())
      .order('ends_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    inviteCode,
    invitedActivated: invited.count ?? 0,
    rewardsThisYear: rewards.count ?? 0,
    rewardsCap: MAX_REFERRAL_REWARDS_PER_YEAR,
    rewardActiveUntil: latest.data?.ends_at ? String(latest.data.ends_at) : null,
  };
}

interface CommissionAggregate {
  readonly period: string;
  readonly commissionCents: number;
  readonly clawbackCents: number;
}

function aggregateByPeriod(rows: ReadonlyArray<{ period: string; commission_cents: number; clawback_cents: number }>): CommissionAggregate[] {
  const byPeriod = new Map<string, { commissionCents: number; clawbackCents: number }>();
  for (const row of rows) {
    const current = byPeriod.get(row.period) ?? { commissionCents: 0, clawbackCents: 0 };
    byPeriod.set(row.period, {
      commissionCents: current.commissionCents + Number(row.commission_cents),
      clawbackCents: current.clawbackCents + Number(row.clawback_cents),
    });
  }
  return [...byPeriod.entries()]
    .map(([period, totals]) => ({ period, ...totals }))
    .sort((a, b) => b.period.localeCompare(a.period));
}

export interface AffiliateDashboard {
  readonly name: string;
  readonly commissionPct: number;
  readonly codes: readonly string[];
  readonly clicks: number;
  readonly activations: number;
  readonly conversions: number;
  readonly commissions: readonly CommissionAggregate[];
}

export async function getAffiliateDashboard(userId: string): Promise<AffiliateDashboard | null> {
  const { data: affiliate, error } = await supabaseAdmin
    .from('affiliates')
    .select('id, name, commission_pct')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching affiliate dashboard', { userId, detail: error.message });
    return null;
  }
  if (!affiliate) return null;

  const { data: codeRows } = await supabaseAdmin
    .from('referral_codes')
    .select('code')
    .eq('affiliate_id', affiliate.id);
  const codes = (codeRows ?? []).map(row => String(row.code));

  if (codes.length === 0) {
    return { name: String(affiliate.name), commissionPct: Number(affiliate.commission_pct), codes, clicks: 0, activations: 0, conversions: 0, commissions: [] };
  }

  const [clicks, referrals, commissions] = await Promise.all([
    supabaseAdmin
      .from('product_events')
      .select('id', { count: 'exact', head: true })
      .eq('name', 'referral_click')
      .in('props->>code', codes),
    supabaseAdmin.from('referrals').select('converted_at').in('code', codes),
    supabaseAdmin
      .from('affiliate_commissions')
      .select('period, commission_cents, clawback_cents')
      .eq('affiliate_id', affiliate.id),
  ]);

  const referralRows = referrals.data ?? [];
  return {
    name: String(affiliate.name),
    commissionPct: Number(affiliate.commission_pct),
    codes,
    clicks: clicks.count ?? 0,
    activations: referralRows.length,
    conversions: referralRows.filter(row => row.converted_at !== null).length,
    commissions: aggregateByPeriod(commissions.data ?? []),
  };
}

export interface AdminAffiliateRow {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly commissionPct: number;
  readonly status: string;
  readonly codes: readonly string[];
  readonly activations: number;
  readonly conversions: number;
  readonly periodCommissionCents: number;
  readonly periodClawbackCents: number;
}

export async function listAffiliatesForAdmin(period: string): Promise<AdminAffiliateRow[] | null> {
  const [affiliates, codes, commissions] = await Promise.all([
    supabaseAdmin.from('affiliates').select('id, name, email, commission_pct, status').order('created_at', { ascending: false }),
    supabaseAdmin.from('referral_codes').select('code, affiliate_id').eq('owner_type', 'affiliate'),
    supabaseAdmin.from('affiliate_commissions').select('affiliate_id, commission_cents, clawback_cents').eq('period', period),
  ]);

  if (affiliates.error || codes.error || commissions.error) {
    logger.error('Error listing affiliates', {
      detail: affiliates.error?.message ?? codes.error?.message ?? commissions.error?.message,
    });
    return null;
  }

  const allCodes = (codes.data ?? []).map(row => String(row.code));
  const referrals = allCodes.length > 0
    ? await supabaseAdmin.from('referrals').select('code, converted_at').in('code', allCodes)
    : { data: [] as Array<{ code: string; converted_at: string | null }> };

  return (affiliates.data ?? []).map(affiliate => {
    const affiliateCodes = (codes.data ?? []).filter(row => row.affiliate_id === affiliate.id).map(row => String(row.code));
    const affiliateReferrals = (referrals.data ?? []).filter(row => affiliateCodes.includes(String(row.code)));
    const periodRows = (commissions.data ?? []).filter(row => row.affiliate_id === affiliate.id);
    return {
      id: String(affiliate.id),
      name: String(affiliate.name),
      email: affiliate.email ? String(affiliate.email) : null,
      commissionPct: Number(affiliate.commission_pct),
      status: String(affiliate.status),
      codes: affiliateCodes,
      activations: affiliateReferrals.length,
      conversions: affiliateReferrals.filter(row => row.converted_at !== null).length,
      periodCommissionCents: periodRows.reduce((sum, row) => sum + Number(row.commission_cents), 0),
      periodClawbackCents: periodRows.reduce((sum, row) => sum + Number(row.clawback_cents), 0),
    };
  });
}

export async function getCommissionReportRows(period: string): Promise<CommissionRow[] | null> {
  const [commissions, affiliates] = await Promise.all([
    supabaseAdmin
      .from('affiliate_commissions')
      .select('affiliate_id, stripe_invoice_id, period, net_amount_cents, commission_cents, clawback_cents')
      .eq('period', period)
      .order('created_at', { ascending: true }),
    supabaseAdmin.from('affiliates').select('id, name'),
  ]);

  if (commissions.error || affiliates.error) {
    logger.error('Error building commission report', { detail: commissions.error?.message ?? affiliates.error?.message });
    return null;
  }

  const names = new Map((affiliates.data ?? []).map(row => [String(row.id), String(row.name)]));
  return (commissions.data ?? []).map(row => ({
    affiliateName: names.get(String(row.affiliate_id)) ?? String(row.affiliate_id),
    invoiceId: String(row.stripe_invoice_id),
    period: String(row.period),
    netAmountCents: Number(row.net_amount_cents),
    commissionCents: Number(row.commission_cents),
    clawbackCents: Number(row.clawback_cents),
  }));
}

export type CreateAffiliateResult = { readonly id: string } | 'code_taken' | 'error';

export async function createAffiliate(input: CreateAffiliateInput): Promise<CreateAffiliateResult> {
  const { data: affiliate, error } = await supabaseAdmin
    .from('affiliates')
    .insert({
      name: input.name,
      email: input.email ?? null,
      commission_pct: input.commissionPct,
      is_business: input.isBusiness,
      user_id: input.userId ?? null,
    })
    .select('id')
    .single();

  if (error || !affiliate) {
    logger.error('Error creating affiliate', { detail: error?.message });
    return 'error';
  }

  const { error: codeError } = await supabaseAdmin.from('referral_codes').insert({
    code: input.code,
    owner_type: 'affiliate',
    affiliate_id: affiliate.id,
    stripe_promotion_code_id: input.stripePromotionCodeId ?? null,
  });

  if (codeError) {
    await supabaseAdmin.from('affiliates').delete().eq('id', affiliate.id);
    if (codeError.code === UNIQUE_VIOLATION) return 'code_taken';
    logger.error('Error creating affiliate code', { detail: codeError.message });
    return 'error';
  }

  return { id: String(affiliate.id) };
}
