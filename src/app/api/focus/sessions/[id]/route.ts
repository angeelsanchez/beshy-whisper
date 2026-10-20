import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { focusFailureResponse, updateFocusSession, updateFocusSessionSchema } from '@/lib/focus-sessions';
import { track } from '@/lib/product-events';

interface RouteParams {
  params: Promise<{ id: string }>;
}

const idSchema = z.string().uuid();

export async function PATCH(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: { id: ['ID inválido'] } }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  }

  const parsed = updateFocusSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const now = new Date();
  const result = await updateFocusSession({
    userId: session.user.id,
    sessionId: parsedId.data,
    input: parsed.data,
    now,
  });

  if (!result.ok) {
    const { status, error } = focusFailureResponse(result.code);
    return NextResponse.json({ error }, { status });
  }
  if (parsed.data.action === 'finish') {
    await track(session.user.id, 'focus_session_finished', {
      kind: result.value.kind,
      minutes: result.value.validMinutes,
    });
  }
  return NextResponse.json({ session: result.value, serverNow: now.toISOString() });
}
