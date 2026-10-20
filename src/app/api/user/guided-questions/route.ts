import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { requireMinPlan } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { getUserGuidedQuestions, replaceUserGuidedQuestions } from '@/lib/guided-questions';
import { NO_CUSTOM_GUIDED_QUESTIONS } from '@/lib/guided-entry';
import { updateGuidedQuestionsSchema } from '@/lib/schemas/guided-questions';

const PAYWALL_FEATURE = 'custom_guided_questions';

export async function GET(_request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const canEdit = await requireMinPlan(session.user.id, 'pro');
  if (!canEdit) {
    return NextResponse.json({ questions: NO_CUSTOM_GUIDED_QUESTIONS, canEdit });
  }

  const questions = await getUserGuidedQuestions(session.user.id);
  if (!questions) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
  return NextResponse.json({ questions, canEdit });
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const userId = session.user.id;

  if (!(await requireMinPlan(userId, 'pro'))) {
    await track(userId, 'paywall_viewed', { feature: PAYWALL_FEATURE });
    return NextResponse.json(
      { error: 'Las preguntas propias son una función del plan Pro.', upgradeRequired: true },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = updateGuidedQuestionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { franja, questions } = parsed.data;
  const saved = await replaceUserGuidedQuestions({ userId, franja, questions });
  if (!saved) {
    return NextResponse.json({ error: 'Error al guardar las preguntas' }, { status: 500 });
  }
  return NextResponse.json({ franja, questions });
}
