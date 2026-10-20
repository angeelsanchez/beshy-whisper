import { NextRequest, NextResponse } from 'next/server';
import { getActivePlan } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { TOWN_UPGRADE_MESSAGES, planSettingsUpdate, townSettingsPatchSchema } from '@/lib/town';
import { getTownSettings, getTownView, saveTownSettings } from '@/lib/town-store';
import { formatPlanDate } from '@/lib/upgrade';
import { getSessionUserId, invalid, readJson, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = townSettingsPatchSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const now = new Date();
    const [current, plan] = await Promise.all([getTownSettings(userId), getActivePlan(userId)]);
    const planned = planSettingsUpdate({ patch: parsed.data, current, plan, now });

    if (!planned.ok && planned.reason === 'upgrade') {
      await track(userId, 'paywall_viewed', { feature: `town_${planned.feature}` });
      return NextResponse.json({ error: TOWN_UPGRADE_MESSAGES[planned.feature], upgradeRequired: true }, { status: 403 });
    }
    if (!planned.ok) {
      return NextResponse.json(
        { error: `Podrás cambiar de barrio a partir del ${formatPlanDate(planned.availableAt)}`, availableAt: planned.availableAt },
        { status: 409 },
      );
    }

    const saved = await saveTownSettings(userId, planned.update, now);
    return NextResponse.json({ town: await getTownView(userId, now, saved) });
  } catch (error) {
    return serverError('town settings PATCH', error);
  }
}
