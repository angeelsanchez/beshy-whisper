import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getStripeClient } from '@/lib/stripe';
import { logger } from '@/lib/logger';
import { PASSWORD_MAX_LENGTH } from '@/lib/schemas/password';
import { safeCompare } from '@/utils/crypto-helpers';

export const ACCOUNT_DELETION_CONFIRMATION = 'ELIMINAR';

export const deleteAccountSchema = z.object({
  confirmation: z.literal(ACCOUNT_DELETION_CONFIRMATION),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH).optional(),
});

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export type AccountDeletionErrorCode = 'stripe_unconfigured' | 'stripe_cancel_failed' | 'db_error';

export class AccountDeletionError extends Error {
  readonly code: AccountDeletionErrorCode;
  readonly step: string;

  constructor(code: AccountDeletionErrorCode, step: string) {
    super(`Account deletion failed at ${step} (${code})`);
    this.name = 'AccountDeletionError';
    this.code = code;
    this.step = step;
  }
}

export interface DeletableAccount {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string | null;
}

interface DbResult<T> {
  readonly data: T | null;
  readonly error: { readonly message: string } | null;
}

interface DeletionStep {
  readonly table: string;
  readonly column: string;
}

const LIVE_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set(['trialing', 'active', 'past_due']);
const STRIPE_RESOURCE_MISSING = 'resource_missing';
const AVATAR_BUCKET = 'avatars';
const BCRYPT_PREFIXES = ['$2a$', '$2b$', '$2y$'] as const;

/**
 * Orden de borrado: hijos antes que padres. `entries` va antes que `habits`
 * porque entry_habit_snapshots.habit_id es NOT NULL con ON DELETE SET NULL
 * (borrar el hábito primero fallaría). Los likes/reposts/objetivos de OTROS
 * usuarios sobre los whispers borrados caen por ON DELETE CASCADE de entry_id.
 */
const PERSONAL_DATA_STEPS: ReadonlyArray<DeletionStep> = [
  { table: 'likes', column: 'user_id' },
  { table: 'reposts', column: 'user_id' },
  { table: 'challenge_entries', column: 'user_id' },
  { table: 'objectives', column: 'user_id' },
  { table: 'manifestation_logs', column: 'user_id' },
  { table: 'manifestations', column: 'user_id' },
  { table: 'entries', column: 'user_id' },
  { table: 'habit_links', column: 'requester_id' },
  { table: 'habit_links', column: 'responder_id' },
  { table: 'habit_badges', column: 'user_id' },
  { table: 'habit_logs', column: 'user_id' },
  { table: 'habits', column: 'user_id' },
  { table: 'direct_messages', column: 'sender_id' },
  { table: 'conversations', column: 'user_a_id' },
  { table: 'conversations', column: 'user_b_id' },
  { table: 'initiative_messages', column: 'user_id' },
  { table: 'initiative_logs', column: 'user_id' },
  { table: 'initiative_participants', column: 'user_id' },
];

const ACCOUNT_DATA_STEPS: ReadonlyArray<DeletionStep> = [
  { table: 'follows', column: 'follower_id' },
  { table: 'follows', column: 'following_id' },
  { table: 'notifications', column: 'user_id' },
  { table: 'push_tokens', column: 'user_id' },
  { table: 'referral_rewards', column: 'user_id' },
  { table: 'referrals', column: 'referred_user_id' },
];

const BILLING_DATA_STEPS: ReadonlyArray<DeletionStep> = [
  { table: 'referral_codes', column: 'user_id' },
  { table: 'subscriptions', column: 'user_id' },
  { table: 'founders', column: 'user_id' },
];

/** Filas que se conservan por obligación legal/contable, sin vínculo al usuario. */
const ANONYMISED_REFERENCES: ReadonlyArray<DeletionStep> = [
  { table: 'affiliates', column: 'user_id' },
  { table: 'product_events', column: 'user_id' },
];

function failIfError(result: { readonly error: { readonly message: string } | null }, step: string): void {
  if (result.error) {
    logger.error('Account deletion step failed', { step, detail: result.error.message });
    throw new AccountDeletionError('db_error', step);
  }
}

async function deleteRows(step: DeletionStep, userId: string): Promise<void> {
  const result = await supabaseAdmin.from(step.table).delete().eq(step.column, userId);
  failIfError(result, `${step.table}.${step.column}`);
}

async function runSteps(steps: ReadonlyArray<DeletionStep>, userId: string): Promise<void> {
  for (const step of steps) {
    await deleteRows(step, userId);
  }
}

async function anonymiseReferences(userId: string): Promise<void> {
  for (const step of ANONYMISED_REFERENCES) {
    const result = await supabaseAdmin.from(step.table).update({ [step.column]: null }).eq(step.column, userId);
    failIfError(result, `${step.table}.${step.column}:anonymise`);
  }
}

function extractIds(rows: ReadonlyArray<Record<string, unknown>> | null, key: string): string[] {
  return (rows ?? []).map(row => String(row[key]));
}

async function deleteCreatedInitiatives(userId: string): Promise<void> {
  const owned = (await supabaseAdmin
    .from('initiatives')
    .select('id')
    .eq('creator_id', userId)) as DbResult<Array<Record<string, unknown>>>;
  failIfError(owned, 'initiatives:lookup');

  const initiativeIds = extractIds(owned.data, 'id');
  if (initiativeIds.length > 0) {
    const messages = await supabaseAdmin.from('initiative_messages').delete().in('initiative_id', initiativeIds);
    failIfError(messages, 'initiative_messages.initiative_id');
  }
  await deleteRows({ table: 'initiatives', column: 'creator_id' }, userId);
}

async function deleteReferralsUsingOwnCodes(userId: string): Promise<void> {
  const codes = (await supabaseAdmin
    .from('referral_codes')
    .select('code')
    .eq('user_id', userId)) as DbResult<Array<Record<string, unknown>>>;
  failIfError(codes, 'referral_codes:lookup');

  const ownCodes = extractIds(codes.data, 'code');
  if (ownCodes.length === 0) return;
  const result = await supabaseAdmin.from('referrals').delete().in('code', ownCodes);
  failIfError(result, 'referrals.code');
}

async function deleteLoginAttempts(email: string): Promise<void> {
  const result = await supabaseAdmin.from('login_attempts').delete().eq('email', email.toLowerCase().trim());
  failIfError(result, 'login_attempts.email');
}

async function removeAvatar(userId: string): Promise<void> {
  const { error } = await supabaseAdmin.storage.from(AVATAR_BUCKET).remove([`${userId}.webp`]);
  if (error) {
    logger.warn('Could not remove avatar during account deletion', { userId, detail: error.message });
  }
}

function isStripeResourceMissing(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { readonly code: unknown }).code === STRIPE_RESOURCE_MISSING;
}

export async function getDeletableAccount(userId: string): Promise<DeletableAccount | null> {
  const result = (await supabaseAdmin
    .from('users')
    .select('id, email, password_hash')
    .eq('id', userId)
    .maybeSingle()) as DbResult<{ id: string; email: string; password_hash: string | null }>;
  failIfError(result, 'users:lookup');

  if (!result.data) return null;
  return { id: result.data.id, email: result.data.email, passwordHash: result.data.password_hash ?? null };
}

/** Mismo criterio que el login (auth.ts): bcrypt o hash SHA256 legacy. */
export async function verifyAccountPassword(password: string, passwordHash: string): Promise<boolean> {
  if (BCRYPT_PREFIXES.some(prefix => passwordHash.startsWith(prefix))) {
    return bcrypt.compare(password, passwordHash);
  }
  const legacyHash = crypto.createHash('sha256').update(password).digest('hex');
  return safeCompare(passwordHash, legacyHash);
}

/**
 * Cancela de inmediato la suscripción viva antes de borrar nada: si el borrado
 * siguiera sin poder hablar con Stripe, el usuario seguiría pagando por una
 * cuenta que ya no existe. Sin Stripe configurado se aborta (503 en la ruta).
 */
export async function cancelLiveSubscription(userId: string): Promise<void> {
  const result = (await supabaseAdmin
    .from('subscriptions')
    .select('stripe_subscription_id, status')
    .eq('user_id', userId)
    .maybeSingle()) as DbResult<{ stripe_subscription_id: string | null; status: string }>;
  failIfError(result, 'subscriptions:lookup');

  const row = result.data;
  if (!row?.stripe_subscription_id || !LIVE_SUBSCRIPTION_STATUSES.has(row.status)) return;
  const subscriptionId = row.stripe_subscription_id;

  const stripe = getStripeClient();
  if (!stripe) {
    logger.error('Account deletion blocked: live subscription but Stripe is not configured', { userId });
    throw new AccountDeletionError('stripe_unconfigured', 'stripe:cancel');
  }

  try {
    await stripe.subscriptions.cancel(subscriptionId);
  } catch (error) {
    if (!isStripeResourceMissing(error)) {
      logger.error('Stripe cancel failed during account deletion', { userId, subscriptionId });
      throw new AccountDeletionError('stripe_cancel_failed', 'stripe:cancel');
    }
  }

  const marked = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'canceled', updated_at: new Date().toISOString() })
    .eq('user_id', userId);
  failIfError(marked, 'subscriptions:mark_canceled');
  logger.info('Subscription canceled for account deletion', { userId, subscriptionId });
}

/**
 * Borra la cuenta y todos sus datos personales. Idempotente: cada paso es un
 * DELETE filtrado, así que reintentarlo tras un fallo parcial termina el trabajo.
 */
export async function deleteUserAccount(userId: string): Promise<void> {
  const account = await getDeletableAccount(userId);
  if (!account) return;

  await cancelLiveSubscription(userId);
  await runSteps(PERSONAL_DATA_STEPS, userId);
  await deleteCreatedInitiatives(userId);
  await runSteps(ACCOUNT_DATA_STEPS, userId);
  await deleteReferralsUsingOwnCodes(userId);
  await runSteps(BILLING_DATA_STEPS, userId);
  await anonymiseReferences(userId);
  await deleteLoginAttempts(account.email);
  await removeAvatar(userId);
  await deleteRows({ table: 'users', column: 'id' }, userId);

  logger.info('Account deleted', { userId });
}
