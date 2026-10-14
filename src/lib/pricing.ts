export type PlanCode = 'free' | 'plus' | 'pro';
export type BillingInterval = 'monthly' | 'semiannual' | 'annual';

export interface PlanPrice {
  readonly monthly: number;
  readonly semiannual: number;
  readonly annual: number;
}

export interface Plan {
  readonly code: PlanCode;
  readonly name: string;
  readonly tagline: string;
  readonly price: PlanPrice | null;
  readonly features: readonly string[];
}

/**
 * Hipótesis de precios pendiente de aprobación (docs/PLAN_MVP_MONETIZACION.md §5.2).
 * IVA incluido, EUR. `null` = sin coste (tier Base).
 */
export const PLANS: readonly Plan[] = [
  {
    code: 'free',
    name: 'Base',
    tagline: 'El journaling y lo social, siempre gratis',
    price: null,
    features: [
      'Whispers de día y noche, modo guiado, feed, likes, reposts, follows y mensajes',
      'Racha silenciosa con día de gracia',
      'Objetivos diarios, preguntas del día y cita diaria',
      'Hasta 3 hábitos activos',
      '1 manifestación activa',
      'Unirte a iniciativas y retos',
      'Exportar whispers como imagen con marca de agua',
    ],
  },
  {
    code: 'plus',
    name: 'Plus',
    tagline: 'Para quien quiere construir hábitos en serio',
    price: { monthly: 5.99, semiannual: 29.99, annual: 39.99 },
    features: [
      'Todo lo del plan Base',
      'Hábitos ilimitados, con niveles y partner',
      'Manifestaciones ilimitadas',
      'Exportar sin marca de agua',
      'Exportar whispers en PDF',
    ],
  },
  {
    code: 'pro',
    name: 'Pro',
    tagline: 'Para construir comunidad alrededor de tus retos',
    price: { monthly: 9.99, semiannual: 49.99, annual: 69.99 },
    features: [
      'Todo lo del plan Plus',
      'Crear iniciativas para tu círculo, con chat, check-ins y estadísticas',
    ],
  },
];

export const TRIAL_DAYS = 14;

/**
 * Placeholder hasta que exista `app_config` en la base de datos (Fase 2 del
 * plan de MVP). Cuando esa tabla exista, esta constante se sustituye por una
 * lectura real de `founders_cap` / recuento de `founders`.
 */
export const FOUNDERS_CAP = 25;
export const FOUNDERS_CLAIMED_PLACEHOLDER = 0;

export function formatPrice(amount: number): string {
  return amount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function monthlyEquivalent(price: PlanPrice, interval: BillingInterval): number {
  if (interval === 'monthly') return price.monthly;
  if (interval === 'semiannual') return price.semiannual / 6;
  return price.annual / 12;
}
