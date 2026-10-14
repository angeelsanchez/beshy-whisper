import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { parseFoundersStatus } from '@/lib/pricing';

export const dynamic = 'force-dynamic';

const CACHE_CONTROL = 'public, max-age=60, s-maxage=60';

/** Público y sin sesión: solo expone el cupo y el recuento agregado, nunca quién es fundador. */
export async function GET(): Promise<NextResponse> {
  const [{ data: config, error: configError }, { count, error: countError }] = await Promise.all([
    supabaseAdmin.from('app_config').select('key, value').in('key', ['founders_cap', 'founders_enabled']),
    supabaseAdmin.from('founders').select('user_id', { count: 'exact', head: true }),
  ]);

  if (configError || countError) {
    logger.error('Error fetching founders status', { detail: configError?.message ?? countError?.message });
    return NextResponse.json({ error: 'No disponible' }, { status: 500 });
  }

  const status = parseFoundersStatus(config ?? [], count ?? 0);
  return NextResponse.json(status, { headers: { 'Cache-Control': CACHE_CONTROL } });
}
