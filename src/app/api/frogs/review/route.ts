import { NextResponse } from 'next/server';
import { getTodayDate } from '@/utils/date-helpers';
import { computeWeeklyReview, getWeekRange, isSunday } from '@/lib/frogs';
import { listFrogsInRange } from '@/lib/frogs-store';
import { gateFeature, getSessionUserId, serverError, unauthorized } from '@/app/api/frogs/frog-route-helpers';

/** Revisión de la semana en curso (lunes–domingo). Sin parámetros de entrada. */
export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    const paywall = await gateFeature(userId, 'review');
    if (paywall) return paywall;

    const today = getTodayDate();
    const range = getWeekRange(today);
    const frogs = await listFrogsInRange(userId, range.start, range.end);
    return NextResponse.json({ review: computeWeeklyReview(frogs, range), isSunday: isSunday(today) });
  } catch (error) {
    return serverError('frog review GET', error);
  }
}
