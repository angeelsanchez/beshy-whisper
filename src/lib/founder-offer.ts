import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { foundersRemaining, parseFoundersStatus, type FoundersStatus } from '@/lib/pricing';
import type { PlanSummary } from '@/lib/entitlements';

const FOUNDERS_CONFIG_KEYS = ['founders_cap', 'founders_enabled'];

/** Cupo, plazas concedidas y si el programa está activo. `null` si la lectura falla. */
export async function getFoundersStatus(): Promise<FoundersStatus | null> {
  const [{ data: config, error: configError }, { count, error: countError }] = await Promise.all([
    supabaseAdmin.from('app_config').select('key, value').in('key', FOUNDERS_CONFIG_KEYS),
    supabaseAdmin.from('founders').select('user_id', { count: 'exact', head: true }),
  ]);

  if (configError || countError) {
    logger.error('Error fetching founders status', { detail: configError?.message ?? countError?.message });
    return null;
  }

  return parseFoundersStatus(config ?? [], count ?? 0);
}

export interface FounderOffer {
  readonly remaining: number;
}

/** Respuesta de GET /api/user/plan: el resumen del plan más la oferta de fundador, si aplica. */
export interface UserPlanResponse extends PlanSummary {
  readonly founderOffer: FounderOffer | null;
}

/**
 * La plaza de miembro fundador solo se concede en la activación (primer
 * whisper) y solo a quien aún no tiene fila en `subscriptions`
 * (`activateUserIfNeeded`). Quien paga antes de activarse pierde la opción,
 * así que esto dice si al usuario todavía le queda: sin fila de suscripción,
 * sin ser ya fundador, con el programa activo y con plazas libres. Ante un
 * error de lectura devuelve `null` (no bloquea el pago), y lo deja en el log.
 */
export async function getFounderOffer(userId: string): Promise<FounderOffer | null> {
  const [subscription, founder, status] = await Promise.all([
    supabaseAdmin.from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('founders').select('user_id').eq('user_id', userId).maybeSingle(),
    getFoundersStatus(),
  ]);

  if (subscription.error || founder.error) {
    logger.error('Error checking founder offer eligibility', {
      userId,
      detail: subscription.error?.message ?? founder.error?.message,
    });
    return null;
  }
  if (subscription.data || founder.data || !status?.enabled) return null;

  const remaining = foundersRemaining(status);
  return remaining > 0 ? { remaining } : null;
}
