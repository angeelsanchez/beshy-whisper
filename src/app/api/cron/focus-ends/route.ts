import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { verifyCronAuthorization } from '@/lib/billing-lifecycle';
import { sendFocusEndNotices } from '@/lib/focus-end-notices';

/**
 * Aviso push de "sesión completada" al llegar el final previsto de una sesión de
 * foco con duración. Pensado para ejecutarse cada minuto; idempotente por sesión
 * (`focus_sessions.end_notified_at`). Sin body: no hay input que validar.
 * Auth: `Authorization: Bearer $CRON_SECRET` comparado en tiempo constante.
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
    const results = await sendFocusEndNotices();
    return NextResponse.json({ success: true, timestamp: new Date().toISOString(), results });
  } catch (error) {
    logger.error('Error in focus-ends cron', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}
