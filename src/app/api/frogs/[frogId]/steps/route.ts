import { NextRequest, NextResponse } from 'next/server';
import { MAX_FROG_STEPS, MAX_FROG_STEP_DEPTH } from '@/lib/frogs';
import { addFrogSteps, getFrogWithSteps, getOwnedFrog } from '@/lib/frogs-store';
import { createFrogStepsSchema, frogIdParamSchema } from '@/lib/schemas/frogs';
import {
  gateFeature,
  getSessionUserId,
  invalid,
  notFound,
  readJson,
  serverError,
  unauthorized,
} from '@/app/api/frogs/frog-route-helpers';

interface RouteParams {
  readonly params: Promise<{ frogId: string }>;
}

const STEP_ERRORS = {
  parent_not_found: { status: 404, error: 'Ese paso ya no existe' },
  too_deep: { status: 400, error: `Como mucho ${MAX_FROG_STEP_DEPTH} niveles de pasos` },
  too_many: { status: 400, error: `Como mucho ${MAX_FROG_STEPS} pasos por sapo` },
} as const;

export async function POST(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsedParams = frogIdParamSchema.safeParse(await params);
  if (!parsedParams.success) return invalid(parsedParams.error);
  const parsed = createFrogStepsSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const paywall = await gateFeature(userId, 'branching');
    if (paywall) return paywall;

    const { frogId } = parsedParams.data;
    const frog = await getOwnedFrog(userId, frogId);
    if (!frog) return notFound();

    const result = await addFrogSteps({ userId, frogId, parentId: parsed.data.parentId, texts: parsed.data.texts });
    if (typeof result === 'string') {
      const { status, error } = STEP_ERRORS[result];
      return NextResponse.json({ error }, { status });
    }
    return NextResponse.json({ frog: await getFrogWithSteps(frog) }, { status: 201 });
  } catch (error) {
    return serverError('frog steps POST', error);
  }
}
