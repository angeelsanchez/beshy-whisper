import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getMaxActiveHabits } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { logger } from '@/lib/logger';

/** Mismo tope absoluto que `POST /api/habits` (MAX_HABITS_PER_USER). */
export const MAX_HABITS_PER_USER = 20;

/**
 * Reactivar un hábito (`isActive: true` sobre uno inactivo) cuenta como crear
 * uno: aplica los mismos límites que `POST /api/habits` para que el PATCH no
 * sirva para saltarse el tope del plan Base. Devuelve la respuesta de error o
 * `null` si se permite.
 */
export async function checkHabitReactivationLimit(
  userId: string,
  habitId: string
): Promise<NextResponse | null> {
  const { count, error } = await supabaseAdmin
    .from('habits')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_active', true)
    .neq('id', habitId);

  if (error) {
    logger.error('Error counting habits for reactivation', { detail: error.message });
    return NextResponse.json({ error: 'Failed to update habit' }, { status: 500 });
  }

  const activeCount = count ?? 0;
  if (activeCount >= MAX_HABITS_PER_USER) {
    return NextResponse.json(
      { error: `Maximum ${MAX_HABITS_PER_USER} active habits allowed` },
      { status: 400 }
    );
  }

  const maxActiveHabits = await getMaxActiveHabits(userId);
  if (activeCount >= maxActiveHabits) {
    await track(userId, 'paywall_viewed', { feature: 'habits_limit', source: 'reactivate' });
    return NextResponse.json(
      {
        error: `El plan Base permite hasta ${maxActiveHabits} hábitos activos. Mejora tu plan para reactivar más.`,
        upgradeRequired: true,
      },
      { status: 403 }
    );
  }

  return null;
}
