import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getMaxHabitLinks, HABIT_LINK_LIMITS } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { logger } from '@/lib/logger';
import { UUID_REGEX } from '@/lib/constants';
import { checkActiveHabitLimit } from '@/app/api/habits/[habitId]/reactivation-limit';

export type HabitLinkLimitSource = 'request' | 'accept';

const HTTP_TOO_MANY = 429;

/**
 * Partners activos de un usuario: invitaciones que ha enviado y siguen
 * pendientes o aceptadas, más las que ha aceptado como invitado. Una
 * invitación recibida y aún pendiente no cuenta (no la ha elegido él).
 */
export async function countActiveHabitLinks(userId: string): Promise<number | null> {
  if (!UUID_REGEX.test(userId)) return null;

  const { count, error } = await supabaseAdmin
    .from('habit_links')
    .select('id', { count: 'exact', head: true })
    .or(
      `and(requester_id.eq.${userId},status.in.(pending,accepted)),and(responder_id.eq.${userId},status.eq.accepted)`
    );

  if (error) {
    logger.error('Error counting active habit links', { detail: error.message });
    return null;
  }
  return count ?? 0;
}

/**
 * Límite de partners de hábito por plan (Base 1, Plus 3, Pro 10). Se aplica
 * al invitar y al aceptar. Devuelve la respuesta de error o `null` si se
 * permite. En Pro no hay plan superior: 429 sin `upgradeRequired`.
 */
export async function checkHabitLinkLimit(
  userId: string,
  source: HabitLinkLimitSource
): Promise<NextResponse | null> {
  const activeCount = await countActiveHabitLinks(userId);
  if (activeCount === null) {
    return NextResponse.json({ error: 'No se pudo comprobar tu límite de partners' }, { status: 500 });
  }

  const maxLinks = await getMaxHabitLinks(userId);
  if (activeCount < maxLinks) return null;

  if (maxLinks >= HABIT_LINK_LIMITS.pro) {
    return NextResponse.json(
      { error: `Has llegado al máximo de ${maxLinks} partners de hábito.` },
      { status: HTTP_TOO_MANY }
    );
  }

  await track(userId, 'paywall_viewed', { feature: 'habit_partners_limit', source });
  return NextResponse.json(
    {
      error: `Tu plan permite ${maxLinks} ${maxLinks === 1 ? 'partner' : 'partners'} de hábito. Mejora tu plan para tener más.`,
      upgradeRequired: true,
    },
    { status: 403 }
  );
}

/** Aceptar suma un partner y crea una copia del hábito: aplica ambos límites del plan. */
export async function checkLinkAcceptLimits(userId: string): Promise<NextResponse | null> {
  return (await checkHabitLinkLimit(userId, 'accept'))
    ?? (await checkActiveHabitLimit({ userId, source: 'link_accept' }));
}
