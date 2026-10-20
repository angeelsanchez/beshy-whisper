import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { blockUserSchema } from '@/lib/schemas/user-safety';
import { blockUser, getBlockRelations, SAFETY_ERRORS } from '@/lib/user-safety';
import { logger } from '@/lib/logger';

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const relations = await getBlockRelations(session.user.id);
  return NextResponse.json(relations, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const parsed = blockUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const result = await blockUser(session.user.id, parsed.data.targetUserId);
    if (!result.ok) {
      const { status, message } = SAFETY_ERRORS[result.code];
      return NextResponse.json({ error: message }, { status });
    }

    return NextResponse.json({ blocked: true }, { status: 201 });
  } catch (error) {
    logger.error('Error in blocks POST', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
