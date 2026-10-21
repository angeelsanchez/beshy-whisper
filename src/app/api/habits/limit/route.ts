import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { countActiveHabits } from '@/app/api/habits/[habitId]/reactivation-limit';
import { getMaxActiveHabits } from '@/lib/entitlements';
import { toLimitMax } from '@/lib/habit-limit';
import { logger } from '@/lib/logger';

/**
 * Cupo de hábitos activos del propio usuario, para avisar antes de abrir el
 * asistente. Sin input: solo sesión. El límite real lo sigue aplicando
 * `POST /api/habits`.
 */
export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const [active, maxActiveHabits] = await Promise.all([
      countActiveHabits(session.user.id),
      getMaxActiveHabits(session.user.id),
    ]);
    if (active === null) {
      return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
    return NextResponse.json(
      { active, max: toLimitMax(maxActiveHabits) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    logger.error('Error fetching habit limit', { detail: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
