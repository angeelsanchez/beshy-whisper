import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { z } from 'zod';

const entryIdParamSchema = z.string().uuid();

interface RouteParams {
  readonly params: Promise<{ entryId: string }>;
}

/**
 * Borrado de un whisper por un admin (moderación). Sustituye al DELETE directo
 * con la anon key que hacía el panel de admin, que la migración RLS
 * 20261014000002 deja sin permiso. Los likes, reposts, objetivos y snapshots
 * del whisper caen por ON DELETE CASCADE de entry_id.
 */
export async function DELETE(_request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores' }, { status: 403 });
  }

  const parsed = entryIdParamSchema.safeParse((await params).entryId);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().formErrors },
      { status: 400 },
    );
  }

  const { data, error } = await supabaseAdmin
    .from('entries')
    .delete()
    .eq('id', parsed.data)
    .select('id');

  if (error) {
    logger.error('Error deleting entry as admin', { detail: error.message });
    return NextResponse.json({ error: 'Error al eliminar el whisper' }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Whisper no encontrado' }, { status: 404 });
  }

  logger.info('Admin deleted entry', { adminId: session.user.id, entryId: parsed.data });
  return NextResponse.json({ deleted: true });
}
