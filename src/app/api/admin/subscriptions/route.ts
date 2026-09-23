import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';

const ADMIN_SUBSCRIPTIONS_LIMIT = 200;

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden ver las suscripciones' }, { status: 403 });
  }

  const [{ data: subscriptions, error: subsError }, { data: plans, error: plansError }, { count: foundersCount }] =
    await Promise.all([
      supabaseAdmin
        .from('subscriptions')
        .select('user_id, plan_code, status, trial_end, current_period_end, cancel_at_period_end, updated_at, users(alias, bsy_id)')
        .order('updated_at', { ascending: false })
        .limit(ADMIN_SUBSCRIPTIONS_LIMIT),
      supabaseAdmin.from('plans').select('code, name'),
      supabaseAdmin.from('founders').select('user_id', { count: 'exact', head: true }),
    ]);

  if (subsError || plansError) {
    logger.error('Error fetching admin subscriptions', { detail: subsError?.message ?? plansError?.message });
    return NextResponse.json({ error: 'Error al obtener suscripciones' }, { status: 500 });
  }

  const tierMix = (subscriptions ?? []).reduce<Record<string, number>>((acc, row) => {
    const key = row.plan_code ?? 'free';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  return NextResponse.json({
    subscriptions: subscriptions ?? [],
    plans: plans ?? [],
    foundersClaimed: foundersCount ?? 0,
    tierMix,
  });
}
