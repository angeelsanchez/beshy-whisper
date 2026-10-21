import { z } from 'zod';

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
  /** Líneas destacadas de la tarjeta, derivadas de `PLAN_FEATURES`. */
  readonly features: readonly string[];
}

export type FeatureValue = 'included' | 'excluded' | { readonly limit: string };

export const FEATURE_GROUPS = ['Escribir', 'Foco', 'Hábitos', 'Comunidad', 'Exportar'] as const;
export type FeatureGroup = (typeof FEATURE_GROUPS)[number];

export interface PlanFeature {
  readonly key: string;
  readonly label: string;
  readonly group: FeatureGroup;
  readonly base: FeatureValue;
  readonly plus: FeatureValue;
  readonly pro: FeatureValue;
}

type Tiers = Pick<PlanFeature, 'base' | 'plus' | 'pro'>;

const ALL: Tiers = { base: 'included', plus: 'included', pro: 'included' };
const PLUS_UP: Tiers = { base: 'excluded', plus: 'included', pro: 'included' };
const PRO_ONLY: Tiers = { base: 'excluded', plus: 'excluded', pro: 'included' };

function limits(base: string, plus: string, pro: string): Tiers {
  return { base: { limit: base }, plus: { limit: plus }, pro: { limit: pro } };
}

/**
 * Solo lo que el servidor aplica (src/lib/entitlements.ts y las rutas que lo
 * usan). No añadir filas de funciones que aún no existen (pueblo, bloqueo de
 * apps, Watch, widgets): docs/PLAN_PRODUCTO_V2.md §3.
 */
export const PLAN_FEATURES: readonly PlanFeature[] = [
  { key: 'whispers', label: 'Whispers de día y de noche, con modo guiado', group: 'Escribir', ...ALL },
  { key: 'goals', label: 'Objetivos diarios', group: 'Escribir', ...ALL },
  { key: 'quote', label: 'Cita diaria y On This Day', group: 'Escribir', ...ALL },
  { key: 'streak', label: 'Racha silenciosa', group: 'Escribir', ...ALL },
  { key: 'stats', label: 'Estadísticas', group: 'Escribir', ...limits('30 días', '12 meses', 'histórico completo') },
  { key: 'manifestations', label: 'Manifestaciones', group: 'Escribir', ...limits('1 activa', 'ilimitadas', 'ilimitadas') },
  { key: 'custom_questions', label: 'Tus propias preguntas guiadas de mañana y noche', group: 'Escribir', ...PRO_ONLY },
  { key: 'focus', label: 'Sesiones de foco ilimitadas', group: 'Foco', ...ALL },
  { key: 'frog', label: 'Un sapo al día, con un primer paso de 2 minutos', group: 'Foco', ...ALL },
  { key: 'frog_steps', label: 'Divide tu sapo en pasos', group: 'Foco', ...PLUS_UP },
  { key: 'frog_templates', label: 'Plantillas según lo que te bloquea', group: 'Foco', ...PLUS_UP },
  { key: 'frog_reminders', label: 'Recordatorios de tu sapo', group: 'Foco', ...PLUS_UP },
  { key: 'frog_shared', label: 'Sapo compartido con tu partner', group: 'Foco', ...PRO_ONLY },
  { key: 'weekly_review', label: 'Revisión semanal', group: 'Foco', ...PRO_ONLY },
  { key: 'town', label: 'Pueblo a tinta: barrios', group: 'Foco', ...limits('1 barrio', 'todos', 'todos') },
  { key: 'town_levels', label: 'Niveles de cada edificio', group: 'Foco', ...limits('hasta 2', 'hasta 4', 'los 5') },
  { key: 'town_specials', label: 'Edificios especiales, nombre y colocación del pueblo', group: 'Foco', ...PRO_ONLY },
  { key: 'habits', label: 'Hábitos', group: 'Hábitos', ...limits('3 activos', '10 activos', 'ilimitados') },
  { key: 'partners', label: 'Partners de accountability', group: 'Hábitos', ...limits('1', '3', '10') },
  { key: 'habit_levels', label: 'Niveles e insignias de hábitos', group: 'Hábitos', ...ALL },
  { key: 'social', label: 'Feed, likes, reposts y follows', group: 'Comunidad', ...ALL },
  { key: 'dms', label: 'Mensajes directos', group: 'Comunidad', ...ALL },
  { key: 'join_initiatives', label: 'Unirte a iniciativas y retos', group: 'Comunidad', ...ALL },
  { key: 'create_initiatives', label: 'Crear iniciativas propias', group: 'Comunidad', ...PRO_ONLY },
  { key: 'initiative_tools', label: 'Chat, check-ins y estadísticas en tus iniciativas', group: 'Comunidad', ...PRO_ONLY },
  { key: 'notifications', label: 'Notificaciones configurables', group: 'Comunidad', ...ALL },
  { key: 'referrals', label: 'Invitar amigos (referidos)', group: 'Comunidad', ...ALL },
  { key: 'export_data', label: 'Descargar tus datos en JSON', group: 'Exportar', ...ALL },
  { key: 'export_image', label: 'Exportar whispers como imagen', group: 'Exportar', ...ALL },
  { key: 'export_clean', label: 'Exportar sin marca de agua', group: 'Exportar', ...PLUS_UP },
  { key: 'export_pdf', label: 'Exportar en PDF', group: 'Exportar', ...PLUS_UP },
];

const PLAN_COLUMN: Record<PlanCode, 'base' | 'plus' | 'pro'> = { free: 'base', plus: 'plus', pro: 'pro' };

const PLAN_HEADLINE_KEYS: Record<PlanCode, readonly string[]> = {
  free: ['whispers', 'focus', 'frog', 'habits'],
  plus: ['stats', 'frog_steps', 'habits', 'partners'],
  pro: ['custom_questions', 'frog_shared', 'habits', 'create_initiatives'],
};

export function featureValue(feature: PlanFeature, plan: PlanCode): FeatureValue {
  return feature[PLAN_COLUMN[plan]];
}

export function featureLine(feature: PlanFeature, value: FeatureValue): string {
  return typeof value === 'object' ? `${feature.label}: ${value.limit}` : feature.label;
}

export function planHeadlines(plan: PlanCode): readonly string[] {
  const keys = PLAN_HEADLINE_KEYS[plan];
  return PLAN_FEATURES.filter((f) => keys.includes(f.key)).map((f) => featureLine(f, featureValue(f, plan)));
}

export function featuresByGroup(group: FeatureGroup): readonly PlanFeature[] {
  return PLAN_FEATURES.filter((f) => f.group === group);
}

/**
 * Precios v2 (docs/PLAN_PRODUCTO_V2.md §3). IVA incluido, EUR. `null` = sin
 * coste (tier Base). Deben coincidir con los precios de Stripe que apuntan las
 * columnas `stripe_price_id_*` de la tabla `plans`.
 */
export const PLANS: readonly Plan[] = [
  {
    code: 'free',
    name: 'Base',
    tagline: 'Escribir, la comunidad y el foco, siempre gratis',
    price: null,
    features: planHeadlines('free'),
  },
  {
    code: 'plus',
    name: 'Plus',
    tagline: 'Para quien quiere construir hábitos en serio',
    price: { monthly: 5.99, semiannual: 29.99, annual: 39.99 },
    features: planHeadlines('plus'),
  },
  {
    code: 'pro',
    name: 'Pro',
    tagline: 'Todo, por poco más que Plus',
    price: { monthly: 6.99, semiannual: 32.99, annual: 44.99 },
    features: planHeadlines('pro'),
  },
];

export const TRIAL_DAYS = 14;
export const RENEWAL_NOTICE_DAYS = 15;
export const WITHDRAWAL_DAYS = 14;

/** Valor por defecto si `app_config.founders_cap` falta o no es válido. */
export const FOUNDERS_CAP = 25;

export interface FoundersStatus {
  readonly cap: number;
  readonly claimed: number;
  readonly enabled: boolean;
}

export const foundersStatusSchema = z.object({
  cap: z.number().int().nonnegative(),
  claimed: z.number().int().nonnegative(),
  enabled: z.boolean(),
});

const foundersCapSchema = z.number().int().nonnegative();

export interface AppConfigRow {
  readonly key: string;
  readonly value: unknown;
}

/** Falla cerrado: si `founders_enabled` no es exactamente `true`, la oferta se oculta. */
export function parseFoundersStatus(rows: readonly AppConfigRow[], claimed: number): FoundersStatus {
  const capRow = rows.find((r) => r.key === 'founders_cap');
  const enabledRow = rows.find((r) => r.key === 'founders_enabled');
  const cap = foundersCapSchema.safeParse(capRow?.value);
  return {
    cap: cap.success ? cap.data : FOUNDERS_CAP,
    claimed: Math.max(0, claimed),
    enabled: enabledRow?.value === true,
  };
}

export function foundersRemaining(status: FoundersStatus): number {
  return Math.max(0, status.cap - status.claimed);
}

/** Donde se publica el primer whisper, que es lo que concede la plaza de fundador. */
export const FIRST_WHISPER_PATH = '/create';

export function remainingSlotsLabel(remaining: number): string {
  return remaining === 1 ? 'queda 1 plaza' : `quedan ${remaining} plazas`;
}

export function formatPrice(amount: number): string {
  return amount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const CENTS = 100;

/** Euros que separan Pro de Plus en un mismo periodo de facturación, redondeado al céntimo. */
export function proPremium(interval: BillingInterval, plans: readonly Plan[] = PLANS): number {
  const plus = plans.find((p) => p.code === 'plus')?.price;
  const pro = plans.find((p) => p.code === 'pro')?.price;
  if (!plus || !pro) return 0;
  return Math.round((pro[interval] - plus[interval]) * CENTS) / CENTS;
}

/** Euros que separan el anual de Pro del anual de Plus (la regla de precios: como mucho 5 €/año). */
export function proAnnualPremium(plans: readonly Plan[] = PLANS): number {
  return proPremium('annual', plans);
}

/** Como `formatPrice`, pero sin decimales cuando el importe es entero ("10" en vez de "10,00"). */
export function formatPriceShort(amount: number): string {
  return Number.isInteger(amount) ? amount.toLocaleString('es-ES') : formatPrice(amount);
}

export function monthlyEquivalent(price: PlanPrice, interval: BillingInterval): number {
  if (interval === 'monthly') return price.monthly;
  if (interval === 'semiannual') return price.semiannual / 6;
  return price.annual / 12;
}
