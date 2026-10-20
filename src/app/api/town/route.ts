import { NextResponse } from 'next/server';
import { getTownView } from '@/lib/town-store';
import { getSessionUserId, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    return NextResponse.json({ town: await getTownView(userId, new Date()) });
  } catch (error) {
    return serverError('town GET', error);
  }
}
