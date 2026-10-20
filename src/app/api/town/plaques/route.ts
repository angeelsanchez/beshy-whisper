import { NextRequest, NextResponse } from 'next/server';
import { plaquesQuerySchema } from '@/lib/town';
import { listPlaques } from '@/lib/town-store';
import { getSessionUserId, invalid, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

/** Placas («¿qué has construido?») de un edificio propio, más recientes primero. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = plaquesQuerySchema.safeParse({ kind: request.nextUrl.searchParams.get('kind') });
  if (!parsed.success) return invalid(parsed.error);

  try {
    return NextResponse.json({ plaques: await listPlaques(userId, parsed.data.kind) });
  } catch (error) {
    return serverError('town plaques GET', error);
  }
}
