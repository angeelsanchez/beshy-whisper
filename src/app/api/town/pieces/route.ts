import { NextRequest, NextResponse } from 'next/server';
import { piecesQuerySchema } from '@/lib/town-pieces';
import { getTownView } from '@/lib/town-store';
import { listDistrictPieces } from '@/lib/town-pieces-store';
import { getSessionUserId, invalid, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

/** Piezas del propio pueblo (una por sesión cerrada), por barrio. `?district=` filtra uno. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = piecesQuerySchema.safeParse({ district: request.nextUrl.searchParams.get('district') ?? undefined });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const town = await getTownView(userId, new Date());
    const districts = await listDistrictPieces({ ownerId: userId, town, district: parsed.data.district, audience: 'owner' });
    return NextResponse.json({ districts });
  } catch (error) {
    return serverError('town pieces GET', error);
  }
}
