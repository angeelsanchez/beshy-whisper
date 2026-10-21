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
const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

export const PLUS_MAX_ACTIVE_HABITS = 10;

/**
 * Plus pasó de hábitos ilimitados a 10 el 2026-10-21 (docs/PLAN_PRODUCTO_V2.md
 * §6). Quien ya pagaba Plus antes de esa fecha conserva ilimitado.
 */
export const PLUS_GRANDFATHER_CUTOFF = '2026-10-21T00:00:00Z';

const PAID_STATUSES: readonly string[] = ['active', 'past_due'];

/**
 * Solo una suscripción de Stripe real (no un trial propio ni una recompensa
 * de referidos) creada antes del corte cuenta como Plus "de los de antes".
 * Limitación conocida: `created_at` es la fecha de la fila, que se crea en la
 * activación (trial de Pro); quien activó antes del corte y pagó Plus después
 * también queda dentro. Se acepta: es generoso, nunca quita nada.
 */
export async function isPlusGrandfathered(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('plan_code, status, stripe_subscription_id, created_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logger.error('Error checking Plus grandfathering', { userId, detail: error.message });
    return false;
  }
  if (!data?.created_at || data.plan_code !== 'plus' || !data.stripe_subscription_id) return false;
  if (!PAID_STATUSES.includes(data.status as string)) return false;
  return new Date(data.created_at as string) < new Date(PLUS_GRANDFATHER_CUTOFF);
}

/**
 * Hábitos activos por plan: Base 3, Plus 10 (ilimitado si es Plus anterior al
 * corte), Pro ilimitado. El tope técnico absoluto (50) vive en
 * `MAX_HABITS_PER_USER` de `@/app/api/habits/[habitId]/reactivation-limit`.
 */
export async function getMaxActiveHabits(userId: string): Promise<number> {
  const plan = await getActivePlan(userId);
  if (plan === 'free') return BASE_MAX_ACTIVE_HABITS;
  if (plan === 'pro') return Number.POSITIVE_INFINITY;
  return (await isPlusGrandfathered(userId)) ? Number.POSITIVE_INFINITY : PLUS_MAX_ACTIVE_HABITS;
}

export const HABIT_LINK_LIMITS: Readonly<Record<PlanCode, number>> = { free: 1, plus: 3, pro: 10 };

/** Partners de hábito (habit_links activos) que puede tener un usuario según su plan. */
export async function getMaxHabitLinks(userId: string): Promise<number> {
  return HABIT_LINK_LIMITS[await getActivePlan(userId)];
}

/** Ventana de estadísticas en días; `null` = histórico completo. */
export const STATS_WINDOW_DAYS: Readonly<Record<PlanCode, number | null>> = {
  free: 30,
  plus: 365,
  pro: null,
};

export async function getStatsWindowDays(userId: string): Promise<number | null> {
  return STATS_WINDOW_DAYS[await getActivePlan(userId)];
}

/**
 * Primer día (YYYY-MM-DD, UTC) visible dentro de la ventana, contando hoy
 * como día 1. `null` si la ventana es ilimitada.
 */
export function statsWindowStartDate(windowDays: number | null, now: Date = new Date()): string | null {
  if (windowDays === null) return null;
  const start = new Date(now.getTime() - (windowDays - 1) * MS_PER_DAY);
  return start.toISOString().slice(0, 10);
}

/** El mayor de dos días YYYY-MM-DD (comparación lexicográfica válida para ese formato). */
export function clampFromDate(requested: string | undefined, windowStart: string | null): string | undefined {
  if (!windowStart) return requested;
  if (!requested) return windowStart;
  return requested > windowStart ? requested : windowStart;
}

export interface PlanSummary extends Entitlements {
  readonly currentPeriodEnd: string | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly hasStripeCustomer: boolean;
}

/**
 * Lo que la tarjeta de plan del perfil necesita. Nunca expone ids de Stripe:
 * solo si existe cliente (para mostrar "Gestionar suscripción").
 */
export async function getPlanSummary(userId: string): Promise<PlanSummary> {
  const [entitlements, { data, error }] = await Promise.all([
    getEntitlements(userId),
    supabaseAdmin
      .from('subscriptions')
      .select('stripe_customer_id, current_period_end, cancel_at_period_end')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (error) {
    logger.error('Error fetching subscription for plan summary', { userId, detail: error.message });
  }

  return {
    ...entitlements,
    currentPeriodEnd: (data?.current_period_end as string | null | undefined) ?? null,
    cancelAtPeriodEnd: Boolean(data?.cancel_at_period_end),
    hasStripeCustomer: Boolean(data?.stripe_customer_id),
  };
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

export async function hasDeclinedFounderOffer(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('product_events')
    .select('id')
    .eq('user_id', userId)
    .eq('name', 'checkout_started')
    .eq('props->>founderOfferAcknowledged', 'true')
    .limit(1);
  if (error) {
    logger.warn('Could not check founder offer acknowledgement', { userId, detail: error.message });
    return false;
  }
  return (data ?? []).length > 0;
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

  // Quien ya eligió "Pagar igualmente" renunció a la plaza: no se le concede aunque su primer
  // whisper llegue antes que el webhook de Stripe (evita fundador gratis + cobro a la vez).
  const founderResult = (await hasDeclinedFounderOffer(userId))
    ? { granted: false, position: null }
    : await tryGrantFounder(userId);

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
