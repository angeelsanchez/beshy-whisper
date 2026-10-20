import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { createChallengeSchema } from '@/lib/schemas/challenges';
import { logger } from '@/lib/logger';
import { z } from 'zod';

const toggleChallengeSchema = z.object({
  challengeId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden ver todos los retos' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('challenges')
    .select('id, title, description, theme, start_date, end_date, is_active, created_at')
    .order('start_date', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: 'Error al obtener retos' }, { status: 500 });
  }

  return NextResponse.json({ challenges: data ?? [] });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden crear retos' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body invalido' }, { status: 400 });
  }

  const parsed = createChallengeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos invalidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { title, description, theme, start_date, end_date } = parsed.data;

  const { data, error } = await supabaseAdmin
    .from('challenges')
    .insert({
      title,
      description,
      theme: theme ?? null,
      start_date,
      end_date,
      is_active: true,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: 'Error al crear el reto' }, { status: 500 });
  }

  return NextResponse.json({ challenge: data }, { status: 201 });
}

/**
 * Activa o desactiva un reto (solo admin). Sustituye al UPDATE directo con la
 * anon key del panel de admin, que la migración RLS 20261014000002 bloquea.
 */
export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden modificar retos' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body invalido' }, { status: 400 });
  }

  const parsed = toggleChallengeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos invalidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { challengeId, isActive } = parsed.data;

  const { data, error } = await supabaseAdmin
    .from('challenges')
    .update({ is_active: isActive })
    .eq('id', challengeId)
    .select('id, is_active')
    .maybeSingle();

  if (error) {
    logger.error('Error updating challenge active state', { detail: error.message });
    return NextResponse.json({ error: 'Error al actualizar el reto' }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: 'Reto no encontrado' }, { status: 404 });
  }

  return NextResponse.json({ challenge: data });
}
