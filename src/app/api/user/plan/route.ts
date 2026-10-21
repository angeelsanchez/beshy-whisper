import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { getPlanSummary } from '@/lib/entitlements';
import { getFounderOffer, type UserPlanResponse } from '@/lib/founder-offer';
import { logger } from '@/lib/logger';

/**
 * Estado del plan del propio usuario (tarjeta del perfil) y, si aún puede
 * conseguir plaza de miembro fundador, cuántas quedan. Sin input: solo sesión.
 */
export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const [summary, founderOffer] = await Promise.all([
      getPlanSummary(session.user.id),
      getFounderOffer(session.user.id),
    ]);
    const body: UserPlanResponse = { ...summary, founderOffer };
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    logger.error('Error fetching plan summary', { detail: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
