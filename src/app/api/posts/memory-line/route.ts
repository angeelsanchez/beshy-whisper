import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import {
  MEMORY_CANDIDATE_LIMIT,
  buildMemoryExcerpt,
  describeMemoryAge,
  memoryCutoffIso,
  pickMemory,
} from '@/utils/memory-helpers';

interface MemoryCandidate {
  readonly mensaje: string;
  readonly fecha: string;
}

function isCandidate(row: unknown): row is MemoryCandidate {
  if (typeof row !== 'object' || row === null) return false;
  const record = row as Record<string, unknown>;
  return typeof record.mensaje === 'string'
    && record.mensaje.trim().length > 0
    && typeof record.fecha === 'string';
}

/**
 * Peak-end close after publishing (Kahneman et al. 1993): one line from the
 * user's own past, never metrics. Only ever reads the caller's own entries.
 */
export async function GET(_request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const now = new Date();
  const { data, error } = await supabaseAdmin
    .from('entries')
    .select('mensaje, fecha')
    .eq('user_id', session.user.id)
    .eq('guest', false)
    .lt('fecha', memoryCutoffIso(now))
    .order('fecha', { ascending: false })
    .limit(MEMORY_CANDIDATE_LIMIT);

  if (error) {
    logger.error('Error fetching memory line', { detail: error.message });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  const memory = pickMemory((data ?? []).filter(isCandidate));
  if (!memory) {
    return NextResponse.json({ memory: null });
  }

  return NextResponse.json({
    memory: {
      excerpt: buildMemoryExcerpt(memory.mensaje),
      ago: describeMemoryAge(memory.fecha, now),
    },
  });
}
