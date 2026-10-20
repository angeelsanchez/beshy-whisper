import { NextRequest, NextResponse } from 'next/server';
import { requireMinPlan } from '@/lib/entitlements';
import { FROG_FEATURE_MIN_PLAN } from '@/lib/frogs';
import { endMyShare, getShareOverview, inviteToShare, updateMyShare } from '@/lib/frog-share';
import { createFrogShareSchema, updateFrogShareSchema } from '@/lib/schemas/frogs';
import {
  gateFeature,
  getSessionUserId,
  invalid,
  notFound,
  readJson,
  serverError,
  unauthorized,
} from '@/app/api/frogs/frog-route-helpers';

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    const canInvite = await requireMinPlan(userId, FROG_FEATURE_MIN_PLAN.share);
    return NextResponse.json({ ...(await getShareOverview(userId, canInvite)), canInvite });
  } catch (error) {
    return serverError('frog share GET', error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = createFrogShareSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const paywall = await gateFeature(userId, 'share');
    if (paywall) return paywall;

    const result = await inviteToShare(userId, parsed.data.partnerId);
    if (result === 'not_partner') {
      return NextResponse.json({ error: 'Solo puedes compartir el sapo con un partner de hábito' }, { status: 403 });
    }
    if (result === 'already_shared') {
      return NextResponse.json({ error: 'Ya compartes el sapo con alguien' }, { status: 409 });
    }
    return NextResponse.json({ share: result }, { status: 201 });
  } catch (error) {
    return serverError('frog share POST', error);
  }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = updateFrogShareSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await updateMyShare(userId, parsed.data);
    if (result === 'not_found') return notFound();
    if (result === 'forbidden') return NextResponse.json({ error: 'No puedes aceptar esta invitación' }, { status: 403 });
    return NextResponse.json({ share: result });
  } catch (error) {
    return serverError('frog share PATCH', error);
  }
}

export async function DELETE(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  try {
    if (!(await endMyShare(userId))) return notFound();
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError('frog share DELETE', error);
  }
}
