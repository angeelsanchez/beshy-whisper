import { NextRequest, NextResponse } from 'next/server';
import { safeCompare } from '@/utils/crypto-helpers';
import { sendPushToUser } from '@/lib/push-notify';
import { logger } from '@/lib/logger';
import { sendNotificationSchema } from '@/lib/schemas/notifications';

export async function POST(request: NextRequest) {
  try {
    const internalKey = process.env.INTERNAL_API_KEY;
    const authHeader = request.headers.get('authorization');
    if (!internalKey || !authHeader || !safeCompare(authHeader, `Bearer ${internalKey}`)) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = sendNotificationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { userId, title, body: notificationBody, data } = parsed.data;

    const sent = await sendPushToUser(userId, {
      title,
      body: notificationBody,
      tag: 'direct-send',
      data: {
        url: data?.entry_id ? `/feed?highlight=${data.entry_id}` : '/feed',
        ...data
      }
    });

    if (sent) {
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { message: 'User has no push token registered or notification failed' },
      { status: 200 }
    );
  } catch (error) {
    logger.error('Error in push notification sending', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
