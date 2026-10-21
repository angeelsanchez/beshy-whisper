import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getMaxActiveHabits } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { logger } from '@/lib/logger';

/**
 * Tope técnico absoluto de hábitos activos, también para Pro "ilimitado":
 * protege el render de /habits y las queries de stats frente a cuentas abusivas.
 */
export const MAX_HABITS_PER_USER = 50;

export type HabitLimitSource = 'create' | 'reactivate' | 'link_accept';

interface ActiveHabitLimitCheck {
  readonly userId: string;
  readonly source: HabitLimitSource;
  /** Hábito que se está reactivando: no cuenta contra sí mismo. */
  readonly excludeHabitId?: string;
}

const ACTION_COPY: Readonly<Record<HabitLimitSource, string>> = {
  create: 'crear más',
  reactivate: 'reactivar más',
  link_accept: 'unirte a más hábitos',
};

export async function countActiveHabits(userId: string, excludeHabitId?: string): Promise<number | null> {
  const base = supabaseAdmin
    .from('habits')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_active', true);
  const { count, error } = excludeHabitId ? await base.neq('id', excludeHabitId) : await base;

  if (error) {
    logger.error('Error counting active habits for limit', { detail: error.message });
    return null;
  }
  return count ?? 0;
}

/**
 * Límite de hábitos activos por plan (Base 3, Plus 10, Pro ilimitado) más el
 * tope técnico. Lo comparten crear (`POST /api/habits`), reactivar (PATCH) y
 * aceptar una invitación de partner (que crea una copia del hábito), para que
 * ningún camino sirva para saltarse el plan. Devuelve la respuesta de error o
 * `null` si se permite.
 */
export async function checkActiveHabitLimit({
  userId,
  source,
  excludeHabitId,
}: ActiveHabitLimitCheck): Promise<NextResponse | null> {
  const activeCount = await countActiveHabits(userId, excludeHabitId);
  if (activeCount === null) {
    return NextResponse.json({ error: 'No se pudo comprobar tu límite de hábitos' }, { status: 500 });
  }

  if (activeCount >= MAX_HABITS_PER_USER) {
    return NextResponse.json(
      { error: `Maximum ${MAX_HABITS_PER_USER} active habits allowed` },
      { status: 400 }
    );
  }

  const maxActiveHabits = await getMaxActiveHabits(userId);
  if (activeCount >= maxActiveHabits) {
    await track(userId, 'paywall_viewed', { feature: 'habits_limit', source });
    return NextResponse.json(
      {
        error: `Tu plan permite hasta ${maxActiveHabits} hábitos activos. Mejora tu plan para ${ACTION_COPY[source]}.`,
        upgradeRequired: true,
      },
      { status: 403 }
    );
  }

  return null;
}

/** Reactivar un hábito inactivo cuenta como crear uno. */
export async function checkHabitReactivationLimit(
  userId: string,
  habitId: string
): Promise<NextResponse | null> {
  return checkActiveHabitLimit({ userId, source: 'reactivate', excludeHabitId: habitId });
}
