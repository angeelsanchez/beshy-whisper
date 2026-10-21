import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { followStatusSchema } from '@/lib/schemas/follows';
import { checkVisitAccess } from '@/lib/town-store';
import { relationFromVisitAccess } from '@/lib/follow-relation';
import { logger } from '@/lib/logger';

/**
 * Relación con otro usuario para decidir qué acciones ofrecer en su perfil
 * ("Enviar mensaje", "Su pueblo"). Un bloqueo responde igual que "sin follow
 * mutuo": no revela la relación. Las rutas de mensajes y pueblo siguen
 * comprobándolo por su cuenta.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const parsed = followStatusSchema.safeParse({ targetUserId: request.nextUrl.searchParams.get('targetUserId') });
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  try {
    const access = await checkVisitAccess(session.user.id, parsed.data.targetUserId);
    return NextResponse.json(relationFromVisitAccess(access), { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    logger.error('Error checking follow relation', { detail: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
