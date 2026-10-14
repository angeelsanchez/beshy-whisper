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

export const FEATURE_GROUPS = ['Escribir', 'Hábitos', 'Comunidad', 'Exportar'] as const;
export type FeatureGroup = (typeof FEATURE_GROUPS)[number];

export interface PlanFeature {
  readonly key: string;
  readonly label: string;
  readonly group: FeatureGroup;
  readonly base: FeatureValue;
  readonly plus: FeatureValue;
  readonly pro: FeatureValue;
}

const ALL: Pick<PlanFeature, 'base' | 'plus' | 'pro'> = { base: 'included', plus: 'included', pro: 'included' };
const PLUS_UP: Pick<PlanFeature, 'base' | 'plus' | 'pro'> = { base: 'excluded', plus: 'included', pro: 'included' };

/**
 * Solo lo que el servidor aplica hoy (src/lib/entitlements.ts y las rutas que
 * lo usan). No añadir filas que no estén respaldadas por una comprobación real.
 */
export const PLAN_FEATURES: readonly PlanFeature[] = [
  { key: 'whispers', label: 'Whispers de día y de noche, con modo guiado', group: 'Escribir', ...ALL },
  { key: 'goals', label: 'Objetivos diarios', group: 'Escribir', ...ALL },
  { key: 'quote', label: 'Cita diaria y On This Day', group: 'Escribir', ...ALL },
  { key: 'streak_stats', label: 'Racha silenciosa y estadísticas', group: 'Escribir', ...ALL },
  { key: 'timer', label: 'Timer de foco', group: 'Escribir', ...ALL },
  {
    key: 'manifestations',
    label: 'Manifestaciones',
    group: 'Escribir',
    base: { limit: '1 activa' },
    plus: { limit: 'ilimitadas' },
    pro: { limit: 'ilimitadas' },
  },
  {
    key: 'habits',
    label: 'Hábitos',
    group: 'Hábitos',
    base: { limit: '3 activos' },
    plus: { limit: 'ilimitados' },
    pro: { limit: 'ilimitados' },
  },
  { key: 'habit_levels', label: 'Niveles, insignias y partner de accountability', group: 'Hábitos', ...ALL },
  { key: 'social', label: 'Feed, likes, reposts y follows', group: 'Comunidad', ...ALL },
  { key: 'dms', label: 'Mensajes directos', group: 'Comunidad', ...ALL },
  { key: 'join_initiatives', label: 'Unirte a iniciativas y retos', group: 'Comunidad', ...ALL },
  {
    key: 'create_initiatives',
    label: 'Crear iniciativas propias',
    group: 'Comunidad',
    base: 'excluded',
    plus: 'excluded',
    pro: 'included',
  },
  {
    key: 'initiative_tools',
    label: 'Chat, check-ins y estadísticas en tus iniciativas',
    group: 'Comunidad',
    base: 'excluded',
    plus: 'excluded',
    pro: 'included',
  },
  { key: 'notifications', label: 'Notificaciones configurables', group: 'Comunidad', ...ALL },
  { key: 'referrals', label: 'Invitar amigos (referidos)', group: 'Comunidad', ...ALL },
  { key: 'export_image', label: 'Exportar whispers como imagen', group: 'Exportar', ...ALL },
  { key: 'export_clean', label: 'Exportar sin marca de agua', group: 'Exportar', ...PLUS_UP },
  { key: 'export_pdf', label: 'Exportar en PDF', group: 'Exportar', ...PLUS_UP },
];

const PLAN_COLUMN: Record<PlanCode, 'base' | 'plus' | 'pro'> = { free: 'base', plus: 'plus', pro: 'pro' };

const PLAN_HEADLINE_KEYS: Record<PlanCode, readonly string[]> = {
  free: ['whispers', 'social', 'habits', 'manifestations'],
  plus: ['habits', 'manifestations', 'export_clean', 'export_pdf'],
  pro: ['create_initiatives', 'initiative_tools'],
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
 * Hipótesis de precios pendiente de aprobación (docs/PLAN_MVP_MONETIZACION.md §5.2).
 * IVA incluido, EUR. `null` = sin coste (tier Base).
 */
export const PLANS: readonly Plan[] = [
  {
    code: 'free',
    name: 'Base',
    tagline: 'El journaling y lo social, siempre gratis',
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
    tagline: 'Para construir comunidad alrededor de tus retos',
    price: { monthly: 9.99, semiannual: 49.99, annual: 69.99 },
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

export function formatPrice(amount: number): string {
  return amount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function monthlyEquivalent(price: PlanPrice, interval: BillingInterval): number {
  if (interval === 'monthly') return price.monthly;
  if (interval === 'semiannual') return price.semiannual / 6;
  return price.annual / 12;
}
