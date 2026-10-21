import { NextRequest, NextResponse } from 'next/server';
import { track } from '@/lib/product-events';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { isMissingOnboardingColumnError, onboardingCompleteSchema } from '@/lib/onboarding';

export async function GET(_request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin
    .from('users')
    .select('onboarded_at')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) {
    if (isMissingOnboardingColumnError(error)) {
      return NextResponse.json({ needsOnboarding: null });
    }
    logger.error('Error fetching onboarding status', { detail: error.message });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  return NextResponse.json({ needsOnboarding: data ? data.onboarded_at === null : false });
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
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = onboardingCompleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  // Only the first completion counts: a second device or a retry never overwrites it.
  const { error } = await supabaseAdmin
    .from('users')
    .update({ onboarded_at: new Date().toISOString(), onboarding_choice: parsed.data.choice })
    .eq('id', session.user.id)
    .is('onboarded_at', null);

  if (error) {
    if (isMissingOnboardingColumnError(error)) {
      return NextResponse.json({ persisted: false });
    }
    logger.error('Error saving onboarding completion', { detail: error.message });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  await track(session.user.id, 'onboarding_choice', { choice: parsed.data.choice });

  return NextResponse.json({ persisted: true });
}
