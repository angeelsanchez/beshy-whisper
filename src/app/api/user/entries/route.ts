import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { getStatsWindowDays, statsWindowStartDate } from '@/lib/entitlements';
import { fetchOwnEntries, ownEntriesQuerySchema, presetUsesStatsWindow } from '@/lib/own-entries';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

/** Whispers del usuario de la sesión, privados incluidos. Nunca de otro usuario. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const parsed = ownEntriesQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const userId = session.user.id;
  const windowStart = presetUsesStatsWindow(parsed.data.fields)
    ? statsWindowStartDate(await getStatsWindowDays(userId))
    : null;

  const result = await fetchOwnEntries({ userId, query: parsed.data, windowStart });
  if (!result.ok) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  return NextResponse.json({ entries: result.entries, windowStart }, { headers: NO_STORE_HEADERS });
}
