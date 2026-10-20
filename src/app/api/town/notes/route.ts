import { NextResponse } from 'next/server';
import { listOwnerNotes } from '@/lib/town-store';
import { getSessionUserId, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

/** Buzón propio: notas que han dejado los amigos al visitar tu pueblo. */
export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    return NextResponse.json({ notes: await listOwnerNotes(userId) });
  } catch (error) {
    return serverError('town notes GET', error);
  }
}
