import { NextRequest, NextResponse } from 'next/server';
import { getTodayDate } from '@/utils/date-helpers';
import { getActivePlan } from '@/lib/entitlements';
import { addDays, getFrogFeatures } from '@/lib/frogs';
import { createFrog, getFrogsByDates } from '@/lib/frogs-store';
import { createFrogSchema } from '@/lib/schemas/frogs';
import { track } from '@/lib/product-events';
import { getSessionUserId, invalid, readJson, serverError, unauthorized } from '@/app/api/frogs/frog-route-helpers';

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    const today = getTodayDate();
    const tomorrow = addDays(today, 1);
    const [frogs, plan] = await Promise.all([getFrogsByDates(userId, [today, tomorrow]), getActivePlan(userId)]);
    return NextResponse.json({
      today: frogs.find((f) => f.date === today) ?? null,
      tomorrow: frogs.find((f) => f.date === tomorrow) ?? null,
      features: getFrogFeatures(plan),
    });
  } catch (error) {
    return serverError('frogs GET', error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = createFrogSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const { title, firstStep, barrier, forDate } = parsed.data;
    const today = getTodayDate();
    const date = forDate === 'tomorrow' ? addDays(today, 1) : today;
    const frog = await createFrog({ userId, date, title, firstStep, barrier: barrier ?? null });
    if (frog === 'exists') {
      return NextResponse.json({ error: 'Ya tienes un sapo para ese día' }, { status: 409 });
    }
    await track(userId, 'frog_created', { barrier: barrier ?? null, forDate });
    return NextResponse.json({ frog }, { status: 201 });
  } catch (error) {
    return serverError('frogs POST', error);
  }
}
