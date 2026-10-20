import { NextRequest, NextResponse } from 'next/server';
import { FROG_BARRIERS, FROG_TEMPLATES } from '@/data/frog-templates';
import { frogTemplatesQuerySchema } from '@/lib/schemas/frogs';
import { gateFeature, getSessionUserId, invalid, serverError, unauthorized } from '@/app/api/frogs/frog-route-helpers';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = frogTemplatesQuerySchema.safeParse({
    barrier: request.nextUrl.searchParams.get('barrier') ?? undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const paywall = await gateFeature(userId, 'templates');
    if (paywall) return paywall;

    const { barrier } = parsed.data;
    const templates = barrier ? [FROG_TEMPLATES[barrier]] : FROG_BARRIERS.map((b) => FROG_TEMPLATES[b]);
    return NextResponse.json({ templates });
  } catch (error) {
    return serverError('frog templates GET', error);
  }
}
