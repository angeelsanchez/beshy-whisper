import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getMaxActiveManifestations } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { logger } from '@/lib/logger';

/** Mismo tope absoluto que `POST /api/manifestations` (MAX_ACTIVE_MANIFESTATIONS). */
export const MAX_ACTIVE_MANIFESTATIONS = 5;

/**
 * Volver a poner una manifestación en `status: 'active'` (desde archived o
 * fulfilled) cuenta como crear una: aplica los mismos límites que
 * `POST /api/manifestations`. Devuelve la respuesta de error o `null`.
 */
export async function checkManifestationReactivationLimit(
  userId: string,
  manifestationId: string
): Promise<NextResponse | null> {
  const { count, error } = await supabaseAdmin
    .from('manifestations')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'active')
    .neq('id', manifestationId);

  if (error) {
    logger.error('Error counting manifestations for reactivation', { detail: error.message });
    return NextResponse.json({ error: 'Failed to update manifestation' }, { status: 500 });
  }

  const activeCount = count ?? 0;
  if (activeCount >= MAX_ACTIVE_MANIFESTATIONS) {
    return NextResponse.json(
      { error: `Maximum ${MAX_ACTIVE_MANIFESTATIONS} active manifestations allowed` },
      { status: 400 }
    );
  }

  const maxActiveManifestations = await getMaxActiveManifestations(userId);
  if (activeCount >= maxActiveManifestations) {
    await track(userId, 'paywall_viewed', { feature: 'manifestations_limit', source: 'reactivate' });
    return NextResponse.json(
      {
        error: `El plan Base permite ${maxActiveManifestations} manifestación activa. Mejora tu plan para reactivar más.`,
        upgradeRequired: true,
      },
      { status: 403 }
    );
  }

  return null;
}
