import { NextRequest, NextResponse } from 'next/server';
import { getActivePlan } from '@/lib/entitlements';
import { computeGrowth, growthQuerySchema } from '@/lib/town';
import { getOwnFinishedSession, getTownInputs, getTownSettings } from '@/lib/town-store';
import { getSessionUserId, invalid, notFound, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

/** Qué ha crecido en el pueblo con una sesión de foco propia ya terminada. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = growthQuerySchema.safeParse({ sessionId: request.nextUrl.searchParams.get('sessionId') });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const session = await getOwnFinishedSession(userId, parsed.data.sessionId);
    if (!session) return notFound();
    const [inputs, settings, plan] = await Promise.all([getTownInputs(userId), getTownSettings(userId), getActivePlan(userId)]);
    const growth = computeGrowth({ kind: session.kind, sessionMinutes: session.validMinutes, inputs, settings, plan });
    return NextResponse.json({ growth });
  } catch (error) {
    return serverError('town growth GET', error);
  }
}
