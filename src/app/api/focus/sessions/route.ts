import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import {
  focusFailureResponse,
  getFocusHistory,
  startFocusSession,
  startFocusSessionSchema,
} from '@/lib/focus-sessions';

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const result = await getFocusHistory(session.user.id, new Date());
  if (!result.ok) {
    const { status, error } = focusFailureResponse(result.code);
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result.value);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  }

  const parsed = startFocusSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const now = new Date();
  const result = await startFocusSession({
    userId: session.user.id,
    kind: parsed.data.kind,
    plannedMinutes: parsed.data.plannedMinutes,
    habitId: parsed.data.habitId ?? null,
    now,
  });

  if (!result.ok) {
    const { status } = focusFailureResponse(result.code);
    const error = result.code === 'conflict' ? 'Ya tienes una sesión de foco en curso' : focusFailureResponse(result.code).error;
    return NextResponse.json({ error, open: result.open ?? null }, { status });
  }
  return NextResponse.json({ session: result.value, serverNow: now.toISOString() }, { status: 201 });
}
