import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { sendPushToUser, sendPushToUserIfEnabled, type PushPayload } from '@/lib/push-notify';
import { PLANS, formatPrice, type BillingInterval, type PlanCode } from '@/lib/pricing';
import { asPaidPlanCode } from '@/lib/billing-plans';
import { getStripeClient } from '@/lib/stripe';
import { safeCompare } from '@/utils/crypto-helpers';
import {
  LEGALLY_REQUIRED_NOTIFICATION_TYPES,
  type NotificationType,
} from '@/types/notification-preferences';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Aviso previo al fin del trial propio (sin tarjeta). */
export const TRIAL_ENDING_NOTICE_DAYS = 3;

/**
 * Ley 10/2025 (art. 97.1.p TRLGDCU): el aviso de renovación debe llegar con
 * al menos 15 días de antelación. El cron es diario, así que la ventana
 * (15, 16] días garantiza que la primera ejecución que ve el periodo lo
 * avisa todavía con >= 15 días. Ver `selectRenewalCandidates` para el
 * caso de periodos más cortos o ejecuciones perdidas.
 */
export const RENEWAL_NOTICE_WINDOW_DAYS = 16;

/** Tope de filas por ejecución para que un cron atrasado no se dispare. */
export const BILLING_CRON_BATCH_LIMIT = 500;

const SUBSCRIPTION_PROFILE_URL = '/profile';
const BILLING_TIMEZONE = 'Europe/Madrid';

export type BillingNotificationType = Extract<NotificationType, 'billing_trial' | 'billing_renewal'>;

// ── Cron auth ────────────────────────────────────────────────────────────────

const cronAuthHeaderSchema = z.string().regex(/^Bearer \S+$/);

export type CronAuthResult = 'ok' | 'unauthorized' | 'misconfigured';

/** `Authorization: Bearer <CRON_SECRET>`, comparado en tiempo constante. */
export function verifyCronAuthorization(authHeader: string | null, cronSecret: string | undefined): CronAuthResult {
  if (!cronSecret) return 'misconfigured';
  const parsed = cronAuthHeaderSchema.safeParse(authHeader);
  if (!parsed.success) return 'unauthorized';
  return safeCompare(parsed.data, `Bearer ${cronSecret}`) ? 'ok' : 'unauthorized';
}

// ── Notificaciones ───────────────────────────────────────────────────────────

export function isLegallyRequiredNotification(type: NotificationType): boolean {
  return LEGALLY_REQUIRED_NOTIFICATION_TYPES.includes(type);
}

/**
 * Excepción explícita a la regla "siempre sendPushToUserIfEnabled": los
 * avisos legalmente obligatorios ignoran las preferencias del usuario. El
 * resto de tipos sigue respetándolas. PUSH_ENABLED=false se respeta siempre
 * (lo aplica sendPushToUser).
 */
export async function dispatchBillingPush(
  userId: string,
  payload: PushPayload,
  type: NotificationType
): Promise<boolean> {
  if (isLegallyRequiredNotification(type)) {
    return sendPushToUser(userId, payload);
  }
  return sendPushToUserIfEnabled(userId, payload, type);
}

export interface BillingNoticeInput {
  readonly userId: string;
  readonly type: BillingNotificationType;
  readonly title: string;
  readonly body: string;
  readonly data: Record<string, unknown>;
}

/**
 * Deja constancia in-app (tabla `notifications`) y envía el push. Devuelve
 * si quedó registrado in-app: el push es best-effort (puede no haber token,
 * o PUSH_ENABLED=false en STG) y no invalida el aviso.
 */
export async function sendBillingNotice({ userId, type, title, body, data }: BillingNoticeInput): Promise<boolean> {
  const payloadData = { url: SUBSCRIPTION_PROFILE_URL, type, ...data };
  const { error } = await supabaseAdmin.from('notifications').insert({
    user_id: userId,
    type,
    title,
    body,
    data: payloadData,
    sent_at: new Date().toISOString(),
  });

  if (error) {
    logger.error('Error logging billing notice', { userId, type, detail: error.message });
  }

  await dispatchBillingPush(userId, { title, body, tag: `${type}-notification`, data: payloadData }, type);
  return !error;
}

// ── Copy (puro) ──────────────────────────────────────────────────────────────

export interface NoticeCopy {
  readonly title: string;
  readonly body: string;
}

export const TRIAL_EXPIRED_COPY: NoticeCopy = {
  title: 'Tu prueba de Pro ha terminado',
  body: 'Tu prueba de Pro ha terminado. Sigues en Base con todo lo esencial; elige un plan cuando quieras.',
};

export function daysUntil(iso: string, now: Date): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / MS_PER_DAY);
}

export function buildTrialEndingCopy(daysLeft: number): NoticeCopy {
  const when = daysLeft <= 1 ? 'mañana' : `en ${daysLeft} días`;
  return {
    title: `Tu prueba de Pro termina ${when}`,
    body: 'Después sigues en Base con todo lo esencial. No te pedimos tarjeta, así que no se te cobrará nada; elige un plan cuando quieras.',
  };
}

export function formatBillingDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: BILLING_TIMEZONE,
  }).format(new Date(iso));
}

const INTERVAL_LABEL: Record<BillingInterval, string> = {
  monthly: 'un mes',
  semiannual: 'seis meses',
  annual: 'un año',
};

const billingIntervalSchema = z.enum(['monthly', 'semiannual', 'annual']);

export function parseBillingInterval(value: unknown): BillingInterval | null {
  const parsed = billingIntervalSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function resolveRenewalAmount(planCode: PlanCode, interval: BillingInterval | null): number | null {
  const plan = PLANS.find((p) => p.code === planCode);
  if (!plan?.price || !interval) return null;
  return plan.price[interval];
}

export interface RenewalCopyInput {
  readonly planCode: PlanCode;
  readonly interval: BillingInterval | null;
  readonly renewalDate: string;
  /** Importe real del precio de la suscripción (IVA incluido); manda sobre la tarifa pública. */
  readonly amount?: number | null;
}

export const RENEWAL_CANCEL_SENTENCE = 'Puedes cancelar cuando quieras desde tu perfil → Suscripción.';

export function buildRenewalCopy({ planCode, interval, renewalDate, amount: realAmount }: RenewalCopyInput): NoticeCopy {
  const planName = PLANS.find((p) => p.code === planCode)?.name ?? planCode;
  const date = formatBillingDate(renewalDate);
  const amount = realAmount ?? resolveRenewalAmount(planCode, interval);
  const charge = amount !== null && interval
    ? `se te cobrarán ${formatPrice(amount)} € (IVA incluido) por ${INTERVAL_LABEL[interval]} más de ${planName}`
    : `se te cobrará el importe vigente de tu plan ${planName}`;

  return {
    title: `Tu suscripción a ${planName} se renueva el ${date}`,
    body: `El ${date} tu suscripción se renovará automáticamente y ${charge}. Si no quieres renovar, cancela antes de esa fecha; si no lo haces, seguirá renovándose. ${RENEWAL_CANCEL_SENTENCE}`,
  };
}

// ── Trial propio (sin Stripe) ────────────────────────────────────────────────

interface TrialRow {
  readonly id: string;
  readonly user_id: string;
  readonly trial_end: string;
}

function trialingWithoutStripe() {
  return supabaseAdmin
    .from('subscriptions')
    .select('id, user_id, trial_end')
    .eq('status', 'trialing')
    .is('stripe_subscription_id', null);
}

/**
 * Baja a Base (status 'canceled', plan_code 'free', igual que lo que
 * `getEntitlements` ya calcula para un trial vencido) y marca el aviso en el
 * mismo UPDATE condicional: si otra ejecución concurrente o un checkout de
 * Stripe se adelantó, el UPDATE no devuelve filas y no se notifica dos veces.
 */
async function expireTrial(row: TrialRow, nowIso: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'canceled', plan_code: 'free', trial_expired_notified_at: nowIso, updated_at: nowIso })
    .eq('id', row.id)
    .eq('status', 'trialing')
    .is('stripe_subscription_id', null)
    .select('id');

  if (error) {
    logger.error('Error expiring trial', { userId: row.user_id, detail: error.message });
    return false;
  }
  if (!data || data.length === 0) return false;

  await track(row.user_id, 'trial_expired', { trialEnd: row.trial_end });
  await sendBillingNotice({ userId: row.user_id, type: 'billing_trial', ...TRIAL_EXPIRED_COPY, data: { notice: 'trial_expired' } });
  return true;
}

export async function expireEndedTrials(now: Date): Promise<number> {
  const nowIso = now.toISOString();
  const { data, error } = await trialingWithoutStripe().lte('trial_end', nowIso).limit(BILLING_CRON_BATCH_LIMIT);

  if (error) {
    logger.error('Error fetching ended trials', { detail: error.message });
    return 0;
  }

  let expired = 0;
  for (const row of (data ?? []) as TrialRow[]) {
    if (await expireTrial(row, nowIso)) expired++;
  }
  return expired;
}

async function notifyTrialEnding(row: TrialRow, now: Date): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .update({ trial_ending_notified_at: now.toISOString() })
    .eq('id', row.id)
    .is('trial_ending_notified_at', null)
    .select('id');

  if (error) {
    logger.error('Error claiming trial ending notice', { userId: row.user_id, detail: error.message });
    return false;
  }
  if (!data || data.length === 0) return false;

  const copy = buildTrialEndingCopy(daysUntil(row.trial_end, now));
  return sendBillingNotice({
    userId: row.user_id,
    type: 'billing_trial',
    ...copy,
    data: { notice: 'trial_ending', trial_end: row.trial_end },
  });
}

export async function notifyEndingTrials(now: Date): Promise<number> {
  const horizon = new Date(now.getTime() + TRIAL_ENDING_NOTICE_DAYS * MS_PER_DAY).toISOString();
  const { data, error } = await trialingWithoutStripe()
    .is('trial_ending_notified_at', null)
    .gt('trial_end', now.toISOString())
    .lte('trial_end', horizon)
    .limit(BILLING_CRON_BATCH_LIMIT);

  if (error) {
    logger.error('Error fetching ending trials', { detail: error.message });
    return 0;
  }

  let notified = 0;
  for (const row of (data ?? []) as TrialRow[]) {
    if (await notifyTrialEnding(row, now)) notified++;
  }
  return notified;
}

export interface TrialLifecycleResult {
  readonly expired: number;
  readonly endingNotified: number;
}

export async function processTrialLifecycle(now: Date = new Date()): Promise<TrialLifecycleResult> {
  const expired = await expireEndedTrials(now);
  const endingNotified = await notifyEndingTrials(now);
  logger.info('Trial lifecycle processed', { expired, endingNotified });
  return { expired, endingNotified };
}

// ── Aviso de renovación (Ley 10/2025) ────────────────────────────────────────

export interface RenewalRow {
  readonly id: string;
  readonly user_id: string;
  readonly stripe_subscription_id?: string | null;
  readonly plan_code: string;
  readonly interval: string | null;
  readonly current_period_end: string;
  readonly renewal_notified_period_end: string | null;
}

/** Un aviso por periodo: el periodo se identifica por su current_period_end. */
export function needsRenewalNotice(row: Pick<RenewalRow, 'current_period_end' | 'renewal_notified_period_end'>): boolean {
  if (!row.renewal_notified_period_end) return true;
  return new Date(row.renewal_notified_period_end).getTime() !== new Date(row.current_period_end).getTime();
}

/** UPDATE optimista: solo gana quien todavía ve el valor anterior. */
async function claimRenewalNotice(row: RenewalRow): Promise<boolean> {
  const base = supabaseAdmin
    .from('subscriptions')
    .update({ renewal_notified_period_end: row.current_period_end })
    .eq('id', row.id)
    .eq('current_period_end', row.current_period_end);
  const guarded = row.renewal_notified_period_end === null
    ? base.is('renewal_notified_period_end', null)
    : base.eq('renewal_notified_period_end', row.renewal_notified_period_end);
  const { data, error } = await guarded.select('id');

  if (error) {
    logger.error('Error claiming renewal notice', { userId: row.user_id, detail: error.message });
    return false;
  }
  return Boolean(data && data.length > 0);
}

const CENTS_PER_EURO = 100;

/**
 * Importe que Stripe cobrará de verdad: un suscriptor con precio antiguo
 * (grandfathering) debe recibir su importe, no la tarifa pública actual.
 */
export async function fetchSubscriptionAmount(stripeSubscriptionId: string | null): Promise<number | null> {
  const stripe = getStripeClient();
  if (!stripe || !stripeSubscriptionId) return null;
  try {
    const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    const unitAmount = subscription.items.data[0]?.price?.unit_amount;
    return typeof unitAmount === 'number' ? unitAmount / CENTS_PER_EURO : null;
  } catch (error) {
    logger.warn('Could not read subscription price for renewal notice', {
      detail: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

async function sendRenewalNotice(row: RenewalRow): Promise<boolean> {
  const planCode = asPaidPlanCode(row.plan_code);
  if (!planCode) return false;
  if (!(await claimRenewalNotice(row))) return false;

  const interval = parseBillingInterval(row.interval);
  if (!interval) {
    logger.warn('Renewal notice without amount: subscription interval unknown', { subscriptionId: row.id });
  }

  const amount = await fetchSubscriptionAmount(row.stripe_subscription_id ?? null);
  const copy = buildRenewalCopy({ planCode, interval, renewalDate: row.current_period_end, amount });
  return sendBillingNotice({
    userId: row.user_id,
    type: 'billing_renewal',
    ...copy,
    data: { notice: 'renewal', renewal_date: row.current_period_end, plan_code: planCode, interval },
  });
}

/**
 * Suscripciones de Stripe activas que se renuevan en <= 16 días y aún no
 * tienen aviso para este periodo. El límite inferior es `now` y no 15 días a
 * propósito: si el cron no corrió un día, o el periodo es más corto que la
 * ventana (p. ej. primer periodo tras un cambio de plan con prorrateo), es
 * mejor avisar tarde que no avisar. Limitación conocida: en esos casos el
 * aviso llega con menos de 15 días; un mensual normal (28–31 días) siempre
 * cae dentro de la ventana, así que su primer aviso llega ~15 días después
 * del alta (el propio checkout ya informa de la renovación automática).
 */
export async function sendRenewalReminders(now: Date = new Date()): Promise<number> {
  const horizon = new Date(now.getTime() + RENEWAL_NOTICE_WINDOW_DAYS * MS_PER_DAY).toISOString();
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('id, user_id, stripe_subscription_id, plan_code, interval, current_period_end, renewal_notified_period_end')
    .eq('status', 'active')
    .not('stripe_subscription_id', 'is', null)
    .eq('cancel_at_period_end', false)
    .gt('current_period_end', now.toISOString())
    .lte('current_period_end', horizon)
    .limit(BILLING_CRON_BATCH_LIMIT);

  if (error) {
    logger.error('Error fetching subscriptions for renewal notices', { detail: error.message });
    return 0;
  }

  let sent = 0;
  for (const row of ((data ?? []) as RenewalRow[]).filter(needsRenewalNotice)) {
    if (await sendRenewalNotice(row)) sent++;
  }
  logger.info('Renewal reminders processed', { sent });
  return sent;
}
