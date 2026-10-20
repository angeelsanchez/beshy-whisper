import { NextRequest, NextResponse } from 'next/server';
import { getTodayDate } from '@/utils/date-helpers';
import { listFrogHistory } from '@/lib/frogs-store';
import { frogHistoryQuerySchema } from '@/lib/schemas/frogs';
import { gateFeature, getSessionUserId, invalid, serverError, unauthorized } from '@/app/api/frogs/frog-route-helpers';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const search = request.nextUrl.searchParams;
  const parsed = frogHistoryQuerySchema.safeParse({
    before: search.get('before') ?? undefined,
    limit: search.get('limit') ?? undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const paywall = await gateFeature(userId, 'history');
    if (paywall) return paywall;

    const before = parsed.data.before ?? getTodayDate();
    const frogs = await listFrogHistory({ userId, before, limit: parsed.data.limit });
    const nextBefore = frogs.length === parsed.data.limit ? frogs[frogs.length - 1].date : null;
    return NextResponse.json({ frogs, nextBefore });
  } catch (error) {
    return serverError('frog history GET', error);
  }
}
