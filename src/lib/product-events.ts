import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { APP_ENV } from '@/lib/constants';

/**
 * Nombres de evento definidos en docs/PLAN_MVP_MONETIZACION.md §6 (Fase 6).
 * Añadir aquí antes de usarlos en `track()` para que el conjunto de eventos
 * quede centralizado y no se dispersen strings sueltos por las rutas.
 */
export type ProductEventName =
  | 'activated'
  | 'founder_granted'
  | 'trial_started'
  | 'trial_expired'
  | 'whisper_created'
  | 'habit_created'
  | 'streak_grace_used'
  | 'initiative_joined'
  | 'dm_sent'
  | 'export_pdf'
  | 'paywall_viewed'
  | 'checkout_started'
  | 'subscribed'
  | 'notification_slot_changed'
  | 'referral_click'
  | 'referral_attributed'
  | 'referral_reward_granted'
  | 'referral_reward_capped'
  | 'focus_session_finished'
  | 'frog_created'
  | 'frog_first_step'
  | 'frog_eaten'
  | 'data_exported'
  | 'onboarding_choice';

/**
 * Registra un evento de producto en `product_events` (tabla creada en la
 * migración 20260909000005, ver Fase 6 del plan). Nunca lanza: un fallo de
 * telemetría no debe romper el flujo que la llama, solo se loguea.
 */
export async function track(
  userId: string | null,
  name: ProductEventName,
  props: Record<string, unknown> = {}
): Promise<void> {
  const { error } = await supabaseAdmin.from('product_events').insert({
    user_id: userId,
    name,
    props,
    app_env: APP_ENV,
  });

  if (error) {
    logger.error('Error recording product event', { name, userId, detail: error.message });
  }
}
