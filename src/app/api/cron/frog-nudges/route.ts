import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { verifyCronAuthorization } from '@/lib/billing-lifecycle';
import { sendFrogNudges } from '@/lib/frog-nudges';

/**
 * Recordatorio matinal del sapo. Pensado para ejecutarse cada 15 minutos
 * (ventana de envío NUDGE_WINDOW_MINUTES en src/lib/frogs.ts); es idempotente
 * por usuario y día. Auth: `Authorization: Bearer $CRON_SECRET` comparado en
 * tiempo constante (safeCompare → crypto.timingSafeEqual).
 */
async function handle(request: NextRequest): Promise<NextResponse> {
  const auth = verifyCronAuthorization(request.headers.get('authorization'), process.env.CRON_SECRET);
  if (auth === 'misconfigured') {
    logger.error('CRON_SECRET not configured');
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
  }
  if (auth === 'unauthorized') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const results = await sendFrogNudges();
    return NextResponse.json({ success: true, timestamp: new Date().toISOString(), results });
  } catch (error) {
    logger.error('Error in frog-nudges cron', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}
