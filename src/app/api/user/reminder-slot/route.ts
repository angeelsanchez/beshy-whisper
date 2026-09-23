import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { resolveReminderSlot } from '@/lib/reminder-slot';
import { updateReminderSlotSchema } from '@/lib/schemas/reminder-slot';

export async function GET(_request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin
    .from('users')
    .select('reminder_slot')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching reminder slot', { detail: error.message });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  return NextResponse.json({ slot: resolveReminderSlot(data?.reminder_slot) });
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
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

  const parsed = updateReminderSlotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { error } = await supabaseAdmin
    .from('users')
    .update({ reminder_slot: parsed.data.slot })
    .eq('id', session.user.id);

  if (error) {
    logger.error('Error updating reminder slot', { detail: error.message });
    return NextResponse.json({ error: 'Error al guardar la franja' }, { status: 500 });
  }

  await track(session.user.id, 'notification_slot_changed', { slot: parsed.data.slot });

  return NextResponse.json({ slot: parsed.data.slot });
}
