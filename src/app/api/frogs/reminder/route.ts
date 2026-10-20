import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_NUDGE_TIME } from '@/lib/frogs';
import { getFrogSettings, saveFrogSettings } from '@/lib/frogs-store';
import { frogReminderSchema } from '@/lib/schemas/frogs';
import {
  gateFeature,
  getSessionUserId,
  invalid,
  readJson,
  serverError,
  unauthorized,
} from '@/app/api/frogs/frog-route-helpers';

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    const settings = await getFrogSettings(userId);
    return NextResponse.json({
      enabled: settings?.nudge_enabled ?? false,
      time: settings?.nudge_time ?? DEFAULT_NUDGE_TIME,
    });
  } catch (error) {
    return serverError('frog reminder GET', error);
  }
}

/** Activar requiere Plus; desactivar siempre está permitido. */
export async function PUT(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = frogReminderSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    if (parsed.data.enabled) {
      const paywall = await gateFeature(userId, 'reminder');
      if (paywall) return paywall;
    }
    await saveFrogSettings(userId, parsed.data.enabled, parsed.data.time);
    return NextResponse.json({ enabled: parsed.data.enabled, time: parsed.data.time });
  } catch (error) {
    return serverError('frog reminder PUT', error);
  }
}
