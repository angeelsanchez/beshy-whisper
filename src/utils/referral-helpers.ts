export const DEFAULT_AFFILIATE_COMMISSION_PCT = 10;
export const AFFILIATE_COMMISSION_WINDOW_MONTHS = 12;
export const REFERRAL_REWARD_MONTHS = 1;
export const MAX_REFERRAL_REWARDS_PER_YEAR = 6;
export const REFERRAL_CODE_REGEX = /^[A-Z0-9_-]{3,32}$/;

const PERCENT = 100;
const USER_CODE_PREFIX = 'AMIGO-';
const USER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const USER_CODE_RANDOM_LENGTH = 6;

export function normalizeReferralCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return REFERRAL_CODE_REGEX.test(code) ? code : null;
}

export function computeCommissionCents(netAmountCents: number, commissionPct: number): number {
  if (netAmountCents <= 0 || commissionPct <= 0) return 0;
  return Math.round((netAmountCents * commissionPct) / PERCENT);
}

export function computeClawbackCents(commissionCents: number, refundedCents: number, chargedCents: number): number {
  if (commissionCents <= 0 || refundedCents <= 0 || chargedCents <= 0) return 0;
  const ratio = Math.min(refundedCents / chargedCents, 1);
  return Math.round(commissionCents * ratio);
}

export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

export function isWithinCommissionWindow(convertedAt: Date, paidAt: Date): boolean {
  return paidAt.getTime() >= convertedAt.getTime()
    && paidAt.getTime() < addMonths(convertedAt, AFFILIATE_COMMISSION_WINDOW_MONTHS).getTime();
}

export function periodKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface RewardWindow {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** Stacks a new reward right after the latest one still running, or starts now. */
export function nextRewardWindow(latestEndsAt: Date | null, now: Date): RewardWindow {
  const startsAt = latestEndsAt && latestEndsAt.getTime() > now.getTime() ? latestEndsAt : now;
  return { startsAt, endsAt: addMonths(startsAt, REFERRAL_REWARD_MONTHS) };
}

export function generateUserReferralCode(randomValues: Uint8Array): string {
  let suffix = '';
  for (let i = 0; i < USER_CODE_RANDOM_LENGTH; i++) {
    suffix += USER_CODE_ALPHABET[randomValues[i % randomValues.length] % USER_CODE_ALPHABET.length];
  }
  return `${USER_CODE_PREFIX}${suffix}`;
}

export interface CommissionRow {
  readonly affiliateName: string;
  readonly invoiceId: string;
  readonly period: string;
  readonly netAmountCents: number;
  readonly commissionCents: number;
  readonly clawbackCents: number;
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function euros(cents: number): string {
  return (cents / PERCENT).toFixed(2);
}

export function buildCommissionCsv(rows: ReadonlyArray<CommissionRow>): string {
  const header = ['afiliado', 'factura_stripe', 'periodo', 'neto_eur', 'comision_eur', 'clawback_eur', 'a_pagar_eur'];
  const lines = rows.map(row => [
    row.affiliateName,
    row.invoiceId,
    row.period,
    euros(row.netAmountCents),
    euros(row.commissionCents),
    euros(row.clawbackCents),
    euros(row.commissionCents - row.clawbackCents),
  ].map(csvCell).join(','));
  return [header.join(','), ...lines].join('\n');
}
