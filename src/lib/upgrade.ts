import type { PlanCode } from '@/lib/pricing';
import type { PlanSummary } from '@/lib/entitlements';

export const PRICING_PATH = '/precios';
export const HTTP_FORBIDDEN = 403;

export const PLAN_LABELS: Readonly<Record<PlanCode, string>> = {
  free: 'Base',
  plus: 'Plus',
  pro: 'Pro',
};

export const DEFAULT_UPGRADE_MESSAGE = 'Mejora tu plan para usar esta función.';
export const TWA_UPGRADE_MESSAGE = 'Esta función es de Plus/Pro.';
export const TWA_SUBSCRIPTION_NOTICE = 'Tu suscripción está activa.';
export const TWA_PLANS_TITLE = 'Tu plan';

/** Destino de los enlaces "Ver planes": `null` dentro de la TWA (Play no admite compras ni llamadas a ellas). */
export function getPricingHref(isTwa: boolean): string | null {
  return isTwa ? null : PRICING_PATH;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** El cuerpo de una respuesta 403 de compuerta de plan (`{ error, upgradeRequired: true }`). */
export function isUpgradeRequiredBody(body: unknown): boolean {
  return isRecord(body) && body.upgradeRequired === true;
}

/** Mensaje del servidor para mostrar en `UpgradePrompt`, o el genérico si no trae uno. */
export function getUpgradeMessage(body: unknown): string {
  if (isRecord(body) && typeof body.error === 'string' && body.error.trim() !== '') return body.error;
  return DEFAULT_UPGRADE_MESSAGE;
}

/**
 * ¿Es esta respuesta un 403 "mejora tu plan"? Lee una copia del cuerpo, así
 * que quien llama puede seguir haciendo `response.json()` después.
 */
export async function isUpgradeRequired(response: Response): Promise<boolean> {
  if (response.status !== HTTP_FORBIDDEN) return false;
  try {
    return isUpgradeRequiredBody(await response.clone().json());
  } catch {
    return false;
  }
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };

export function formatPlanDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', DATE_FORMAT);
}

type PlanStatusInput = Pick<
  PlanSummary,
  'planCode' | 'isFounder' | 'status' | 'trialEnd' | 'currentPeriodEnd' | 'cancelAtPeriodEnd'
>;

/** Una línea de estado sobria para la tarjeta de plan del perfil. */
export function describePlanStatus(summary: PlanStatusInput, options: { readonly isTwa?: boolean } = {}): string {
  if (summary.isFounder) return 'Miembro fundador: Pro de por vida';
  if (summary.planCode === 'free') return 'Plan gratuito';
  if (summary.status === 'trialing' && summary.trialEnd) return `Prueba hasta el ${formatPlanDate(summary.trialEnd)}`;
  if (summary.cancelAtPeriodEnd && summary.currentPeriodEnd) {
    return `Se cancela el ${formatPlanDate(summary.currentPeriodEnd)}`;
  }
  if (summary.status === 'past_due') {
    return options.isTwa ? 'Pago pendiente' : 'Pago pendiente: revisa tu método de pago';
  }
  if (summary.currentPeriodEnd) return `Activo · se renueva el ${formatPlanDate(summary.currentPeriodEnd)}`;
  return 'Activo';
}

const FILENAME_PATTERN = /filename="([^"]+)"/;
export const DEFAULT_EXPORT_FILENAME = 'beshy-whisper-datos.json';

export function filenameFromDisposition(header: string | null): string {
  return header?.match(FILENAME_PATTERN)?.[1] ?? DEFAULT_EXPORT_FILENAME;
}
