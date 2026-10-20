import { NextRequest, NextResponse } from 'next/server';
import { applyFrogAction, canWriteFeeling, type FrogAction, type FrogStatus } from '@/lib/frogs';
import { deleteFrog, getFrogWithSteps, getOwnedFrog, updateFrog, type FrogUpdate } from '@/lib/frogs-store';
import { frogIdParamSchema, updateFrogSchema } from '@/lib/schemas/frogs';
import { track, type ProductEventName } from '@/lib/product-events';
import {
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

const ACTION_EVENTS: Readonly<Partial<Record<FrogAction, ProductEventName>>> = {
  first_step_done: 'frog_first_step',
  done: 'frog_eaten',
};

function conflict(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 409 });
}

export async function PATCH(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsedParams = frogIdParamSchema.safeParse(await params);
  if (!parsedParams.success) return invalid(parsedParams.error);
  const parsed = updateFrogSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const { frogId } = parsedParams.data;
    const current = await getOwnedFrog(userId, frogId);
    if (!current) return notFound();

    const { title, firstStep, barrier, action, feeling } = parsed.data;
    const statusPatch = action
      ? applyFrogAction({ status: current.status, firstStepDoneAt: current.first_step_done_at }, action, new Date().toISOString())
      : null;
    if (action && !statusPatch) return conflict('Ese cambio no aplica al estado actual del sapo');

    const nextStatus: FrogStatus = statusPatch?.status ?? current.status;
    if (feeling !== undefined && !canWriteFeeling(nextStatus)) {
      return conflict('Puedes escribir cómo te sentiste cuando te comas el sapo');
    }

    const patch: FrogUpdate = {
      ...(title === undefined ? {} : { title }),
      ...(firstStep === undefined ? {} : { first_step: firstStep }),
      ...(barrier === undefined ? {} : { barrier }),
      ...(feeling === undefined ? {} : { feeling: feeling || null }),
    };
    const updated = await updateFrog(userId, frogId, { ...patch, ...(statusPatch ?? {}) });
    const event = action ? ACTION_EVENTS[action] : undefined;
    if (event) await track(userId, event, { barrier: updated.barrier });
    return NextResponse.json({ frog: await getFrogWithSteps(updated) });
  } catch (error) {
    return serverError('frogs PATCH', error);
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsedParams = frogIdParamSchema.safeParse(await params);
  if (!parsedParams.success) return invalid(parsedParams.error);

  try {
    const { frogId } = parsedParams.data;
    if (!(await getOwnedFrog(userId, frogId))) return notFound();
    await deleteFrog(userId, frogId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError('frogs DELETE', error);
  }
}
