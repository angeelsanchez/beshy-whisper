import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { sendRenewalReminders, verifyCronAuthorization } from '@/lib/billing-lifecycle';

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
    const sent = await sendRenewalReminders();
    return NextResponse.json({ success: true, timestamp: new Date().toISOString(), results: { sent } });
  } catch (error) {
    logger.error('Error in renewal-reminders cron', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}
