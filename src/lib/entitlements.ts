import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { TRIAL_DAYS, type PlanCode } from '@/lib/pricing';
import { hasActiveReferralReward } from '@/lib/referral-rewards';

export type SubscriptionStatus = 'none' | 'trialing' | 'active' | 'past_due' | 'canceled';

export interface Entitlements {
  readonly planCode: PlanCode;
  readonly isFounder: boolean;
  readonly status: SubscriptionStatus;
  readonly trialEnd: string | null;
}

const DEFAULT_ENTITLEMENTS: Entitlements = {
  planCode: 'free',
  isFounder: false,
  status: 'none',
  trialEnd: null,
};

export const BASE_MAX_ACTIVE_HABITS = 3;

/**
 * Combina la suscripción del usuario, si es fundador, y si su prueba sigue
 * vigente en un único plan efectivo. Un fundador siempre es Pro. Una prueba
 * expirada cae a Base aunque `subscriptions.plan_code` siga diciendo 'pro'
 * (el webhook de Stripe / el cron de expiración son quienes corrigen esa fila
 * más tarde; mientras tanto esta función ya calcula el estado correcto).
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const [{ data: founder }, { data: subscription, error }] = await Promise.all([
    supabaseAdmin.from('founders').select('user_id').eq('user_id', userId).maybeSingle(),
    supabaseAdmin
      .from('subscriptions')
      .select('plan_code, status, trial_end')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (founder) {
    return { planCode: 'pro', isFounder: true, status: 'active', trialEnd: null };
  }

  if (error) {
    logger.error('Error fetching subscription for entitlements', { userId, detail: error.message });
    return DEFAULT_ENTITLEMENTS;
  }

  if (!subscription) {
    return applyReferralReward(userId, DEFAULT_ENTITLEMENTS);
  }

  const status = subscription.status as SubscriptionStatus;
  const trialEnd = subscription.trial_end as string | null;
  const trialExpired = status === 'trialing' && trialEnd !== null && new Date(trialEnd) <= new Date();

  if (trialExpired) {
    return applyReferralReward(userId, { planCode: 'free', isFounder: false, status: 'none', trialEnd });
  }

  const planCode = (subscription.plan_code as PlanCode) ?? 'free';
  const isPaidActive = status === 'trialing' || status === 'active' || status === 'past_due';

  return applyReferralReward(userId, {
    planCode: isPaidActive ? planCode : 'free',
    isFounder: false,
    status,
    trialEnd,
  });
}

/** A running referral reward lifts a Base user to Plus; it never downgrades a paid plan. */
async function applyReferralReward(userId: string, base: Entitlements): Promise<Entitlements> {
  if (base.planCode !== 'free') return base;
  return (await hasActiveReferralReward(userId)) ? { ...base, planCode: 'plus' } : base;
}

export async function getActivePlan(userId: string): Promise<PlanCode> {
  const entitlements = await getEntitlements(userId);
  return entitlements.planCode;
}

export async function getMaxActiveHabits(userId: string): Promise<number> {
  const plan = await getActivePlan(userId);
  return plan === 'free' ? BASE_MAX_ACTIVE_HABITS : Number.POSITIVE_INFINITY;
}

export const BASE_MAX_ACTIVE_MANIFESTATIONS = 1;

export async function getMaxActiveManifestations(userId: string): Promise<number> {
  const plan = await getActivePlan(userId);
  return plan === 'free' ? BASE_MAX_ACTIVE_MANIFESTATIONS : Number.POSITIVE_INFINITY;
}

const PLAN_RANK: Record<PlanCode, number> = { free: 0, plus: 1, pro: 2 };

/**
 * Compuerta genérica de features por nivel mínimo de plan (§5.1 del plan de
 * MVP: export sin marca/PDF, manifestaciones ilimitadas, timer, resumen
 * semanal → Plus; crear iniciativas/retos → Pro). Un fundador siempre pasa
 * porque `getActivePlan` ya lo resuelve a 'pro'.
 */
export async function requireMinPlan(userId: string, minPlan: PlanCode): Promise<boolean> {
  const plan = await getActivePlan(userId);
  return PLAN_RANK[plan] >= PLAN_RANK[minPlan];
}

interface FounderGrantResult {
  readonly granted: boolean;
  readonly position: number | null;
}

async function tryGrantFounder(userId: string): Promise<FounderGrantResult> {
  const { data, error } = await supabaseAdmin.rpc('grant_founder_if_available', {
    p_user_id: userId,
  });

  if (error) {
    logger.error('Error granting founder status', { userId, detail: error.message });
    return { granted: false, position: null };
  }

  const row = Array.isArray(data) ? data[0] : data;
  return { granted: Boolean(row?.granted), position: row?.position ?? null };
}

const TRIAL_DAYS_CONFIG_KEY = 'trial_days';
const MIN_TRIAL_DAYS = 1;
const MAX_TRIAL_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseTrialDays(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isInteger(parsed)) return null;
  return parsed >= MIN_TRIAL_DAYS && parsed <= MAX_TRIAL_DAYS ? parsed : null;
}

/**
 * Días de prueba de Pro configurados en `app_config.trial_days` (editable
 * desde admin). Cae a `TRIAL_DAYS` si la fila no existe, la lectura falla o
 * el valor no es un entero razonable, para que un error de configuración
 * nunca deje a nadie sin prueba ni con una prueba absurda.
 */
export async function getTrialDays(): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('app_config')
    .select('value')
    .eq('key', TRIAL_DAYS_CONFIG_KEY)
    .maybeSingle();

  if (error) {
    logger.error('Error reading trial_days from app_config', { detail: error.message });
    return TRIAL_DAYS;
  }

  const configured = parseTrialDays(data?.value);
  if (data && configured === null) {
    logger.warn('Invalid app_config.trial_days, using default', { fallback: TRIAL_DAYS });
  }
  return configured ?? TRIAL_DAYS;
}

/**
 * Se llama en la activación (primer whisper publicado). Si el usuario no
 * tiene ya una fila en `subscriptions`, intenta concederle plaza de fundador
 * y, si no queda cupo, le arranca el trial de Pro sin tarjeta. Idempotente:
 * si ya existe una suscripción para este usuario, no hace nada. Sin
 * `trialDays` explícito usa `app_config.trial_days` (ver `getTrialDays`).
 */
export async function activateUserIfNeeded(userId: string, trialDays?: number): Promise<boolean> {
  const { data: existing, error: existingError } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (existingError) {
    logger.error('Error checking existing subscription on activation', { userId, detail: existingError.message });
    return false;
  }

  if (existing) return false;

  const founderResult = await tryGrantFounder(userId);

  if (founderResult.granted) {
    logger.info('Founder slot granted', { userId, position: founderResult.position });
    const { error: insertError } = await supabaseAdmin.from('subscriptions').insert({
      user_id: userId,
      plan_code: 'pro',
      status: 'active',
    });
    if (insertError) {
      logger.error('Error inserting founder subscription row', { userId, detail: insertError.message });
      return false;
    }
    await track(userId, 'founder_granted', { position: founderResult.position });
    return true;
  }

  const effectiveTrialDays = trialDays ?? (await getTrialDays());
  const trialEnd = new Date(Date.now() + effectiveTrialDays * MS_PER_DAY).toISOString();
  const { error: insertError } = await supabaseAdmin.from('subscriptions').insert({
    user_id: userId,
    plan_code: 'pro',
    status: 'trialing',
    trial_end: trialEnd,
  });

  if (insertError) {
    logger.error('Error inserting trial subscription row', { userId, detail: insertError.message });
    return false;
  }

  logger.info('Trial started on activation', { userId, trialEnd, trialDays: effectiveTrialDays });
  await track(userId, 'trial_started', { trialEnd, trialDays: effectiveTrialDays });
  return true;
}
