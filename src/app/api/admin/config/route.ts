import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import { updateAppConfigSchema } from '@/lib/schemas/admin-config';

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden ver la configuración' }, { status: 403 });
  }

  const [{ data: config, error: configError }, { count: foundersCount, error: countError }] = await Promise.all([
    supabaseAdmin.from('app_config').select('key, value, updated_at').order('key'),
    supabaseAdmin.from('founders').select('user_id', { count: 'exact', head: true }),
  ]);

  if (configError || countError) {
    logger.error('Error fetching app_config', { detail: configError?.message ?? countError?.message });
    return NextResponse.json({ error: 'Error al obtener la configuración' }, { status: 500 });
  }

  return NextResponse.json({ config: config ?? [], foundersClaimed: foundersCount ?? 0 });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden modificar la configuración' }, { status: 403 });
  }

  const body: unknown = await request.json();
  const parsed = updateAppConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const { key, value } = parsed.data;
  const { error } = await supabaseAdmin
    .from('app_config')
    .update({ value, updated_at: new Date().toISOString() })
    .eq('key', key);

  if (error) {
    logger.error('Error updating app_config', { key, detail: error.message });
    return NextResponse.json({ error: 'Error al guardar el cambio' }, { status: 500 });
  }

  logger.info('app_config updated', { key, value, byUserId: session.user.id });
  return NextResponse.json({ success: true });
}
