import { NextResponse } from 'next/server';
import { getFoundersStatus } from '@/lib/founder-offer';

export const dynamic = 'force-dynamic';

const CACHE_CONTROL = 'public, max-age=60, s-maxage=60';

/** Público y sin sesión: solo expone el cupo y el recuento agregado, nunca quién es fundador. */
export async function GET(): Promise<NextResponse> {
  const status = await getFoundersStatus();
  if (!status) {
    return NextResponse.json({ error: 'No disponible' }, { status: 500 });
  }
  return NextResponse.json(status, { headers: { 'Cache-Control': CACHE_CONTROL } });
}
