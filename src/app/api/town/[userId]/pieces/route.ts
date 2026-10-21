import { NextRequest, NextResponse } from 'next/server';
import { townUserIdSchema } from '@/lib/town';
import { piecesQuerySchema } from '@/lib/town-pieces';
import { checkVisitAccess, getTownView } from '@/lib/town-store';
import { listDistrictPieces } from '@/lib/town-pieces-store';
import { getSessionUserId, invalid, serverError, unauthorized, visitDenied } from '@/app/api/town/town-route-helpers';

interface RouteContext {
  readonly params: Promise<{ readonly userId: string }>;
}

/** Piezas del pueblo de un amigo (mismo acceso que la visita): solo barrios visibles, sin minutos ni placas. */
export async function GET(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  const id = townUserIdSchema.safeParse((await params).userId);
  if (!id.success) return invalid(id.error);
  const query = piecesQuerySchema.safeParse({ district: request.nextUrl.searchParams.get('district') ?? undefined });
  if (!query.success) return invalid(query.error);

  try {
    const access = await checkVisitAccess(viewerId, id.data);
    if (!access.ok) return visitDenied(access.reason);
    const town = await getTownView(id.data, new Date(), access.settings);
    const districts = await listDistrictPieces({ ownerId: id.data, town, district: query.data.district, audience: 'visitor' });
    return NextResponse.json({ districts });
  } catch (error) {
    return serverError('town visit pieces GET', error);
  }
}
