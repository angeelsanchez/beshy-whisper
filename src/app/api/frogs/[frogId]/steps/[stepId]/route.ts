import { NextRequest, NextResponse } from 'next/server';
import { deleteFrogStep, getFrogWithSteps, getOwnedFrog, updateFrogStep } from '@/lib/frogs-store';
import { frogStepParamsSchema, updateFrogStepSchema } from '@/lib/schemas/frogs';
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
  readonly params: Promise<{ frogId: string; stepId: string }>;
}

/** Marcar pasos existentes es libre; editarlos requiere Plus. */
export async function PATCH(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsedParams = frogStepParamsSchema.safeParse(await params);
  if (!parsedParams.success) return invalid(parsedParams.error);
  const parsed = updateFrogStepSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const paywall = parsed.data.text === undefined ? null : await gateFeature(userId, 'branching');
    if (paywall) return paywall;

    const { frogId, stepId } = parsedParams.data;
    const frog = await getOwnedFrog(userId, frogId);
    if (!frog) return notFound();

    const step = await updateFrogStep({ userId, frogId, stepId, ...parsed.data });
    if (!step) return notFound();
    return NextResponse.json({ frog: await getFrogWithSteps(frog) });
  } catch (error) {
    return serverError('frog step PATCH', error);
  }
}

/** Borrar un paso propio no requiere plan: nunca se bloquea quitar datos propios. */
export async function DELETE(_request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsedParams = frogStepParamsSchema.safeParse(await params);
  if (!parsedParams.success) return invalid(parsedParams.error);

  try {
    const { frogId, stepId } = parsedParams.data;
    const frog = await getOwnedFrog(userId, frogId);
    if (!frog) return notFound();
    if (!(await deleteFrogStep(userId, frogId, stepId))) return notFound();
    return NextResponse.json({ frog: await getFrogWithSteps(frog) });
  } catch (error) {
    return serverError('frog step DELETE', error);
  }
}
