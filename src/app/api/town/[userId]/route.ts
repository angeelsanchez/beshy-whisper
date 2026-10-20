import { NextRequest, NextResponse } from 'next/server';
import { getTodayDate } from '@/utils/date-helpers';
import { toVisitorTown, townUserIdSchema } from '@/lib/town';
import { checkVisitAccess, getTownView, hasNoteToday } from '@/lib/town-store';
import { getSessionUserId, invalid, serverError, unauthorized, visitDenied } from '@/app/api/town/town-route-helpers';

interface RouteContext {
  readonly params: Promise<{ readonly userId: string }>;
}

/** Visita de solo lectura al pueblo de un amigo con follow mutuo. */
export async function GET(_request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  const parsed = townUserIdSchema.safeParse((await params).userId);
  if (!parsed.success) return invalid(parsed.error);
  const ownerId = parsed.data;

  try {
    const access = await checkVisitAccess(viewerId, ownerId);
    if (!access.ok) return visitDenied(access.reason);
    const [town, noteLeftToday] = await Promise.all([
      getTownView(ownerId, new Date(), access.settings),
      hasNoteToday(ownerId, viewerId, getTodayDate()),
    ]);
    return NextResponse.json({ town: toVisitorTown({ town, ownerId, ownerAlias: access.ownerAlias, noteLeftToday }) });
  } catch (error) {
    return serverError('town visit GET', error);
  }
}
