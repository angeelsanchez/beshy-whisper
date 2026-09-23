import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { safeCompare } from '@/utils/crypto-helpers';
import { REMINDER_SLOTS, REMINDER_SLOT_CONFIG, type ReminderSlot } from '@/lib/reminder-slot';

function describeNextSlot(slot: ReminderSlot, currentTime: number): string {
  const config = REMINDER_SLOT_CONFIG[slot];
  if (currentTime < config.start) return config.time;
  if (currentTime < config.end) return 'Active';
  return `Tomorrow ${config.time}`;
}

function verifyCronAuth(request: NextRequest): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    logger.error('CRON_SECRET not configured');
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
  }
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !safeCompare(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function POST(_request: NextRequest): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'Deprecated. Use /api/notifications/cron-reminders instead.' },
    { status: 410 }
  );
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const authError = verifyCronAuth(request);
  if (authError) return authError;

  try {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTime = currentHour * 60 + currentMinute;

    const status = {
      currentTime: `${currentHour.toString().padStart(2, '0')}:${currentMinute.toString().padStart(2, '0')}`,
      nextReminders: Object.fromEntries(
        REMINDER_SLOTS.map(slot => [slot, describeNextSlot(slot, currentTime)])
      ),
      systemStatus: 'Active'
    };

    return NextResponse.json(status);
  } catch (error) {
    logger.error('Error getting reminder status', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({
      error: 'Internal server error'
    }, { status: 500 });
  }
}
