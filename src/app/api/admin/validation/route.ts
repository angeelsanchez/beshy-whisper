import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import type { ProductEventName } from '@/lib/product-events';

const VALIDATION_WINDOW_DAYS = 7;

interface EventRow {
  readonly name: ProductEventName;
  readonly user_id: string | null;
}

function countUniqueUsersByEvent(rows: readonly EventRow[]): Record<string, number> {
  const usersByEvent = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.user_id) continue;
    const set = usersByEvent.get(row.name) ?? new Set<string>();
    set.add(row.user_id);
    usersByEvent.set(row.name, set);
  }
  return Object.fromEntries(Array.from(usersByEvent.entries()).map(([name, users]) => [name, users.size]));
}

function countUniqueUsers(rows: readonly EventRow[], names: readonly ProductEventName[]): number {
  const users = new Set<string>();
  for (const row of rows) {
    if (row.user_id && (names as readonly string[]).includes(row.name)) users.add(row.user_id);
  }
  return users.size;
}

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores pueden ver la validación' }, { status: 403 });
  }

  const since = new Date(Date.now() - VALIDATION_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: recentEvents, error: eventsError }, { data: subscriptions, error: subsError }] = await Promise.all([
    supabaseAdmin.from('product_events').select('name, user_id').gte('created_at', since).limit(10000),
    supabaseAdmin.from('subscriptions').select('plan_code'),
  ]);

  if (eventsError || subsError) {
    logger.error('Error fetching admin validation data', { detail: eventsError?.message ?? subsError?.message });
    return NextResponse.json({ error: 'Error al obtener los datos de validación' }, { status: 500 });
  }

  const rows = (recentEvents ?? []) as EventRow[];
  const dauByFeature = countUniqueUsersByEvent(rows);

  const activated = countUniqueUsers(rows, ['founder_granted', 'trial_started']);
  const trialing = countUniqueUsers(rows, ['trial_started']);
  const subscribed = countUniqueUsers(rows, ['subscribed']);

  const tierMix = (subscriptions ?? []).reduce<Record<string, number>>((acc, row) => {
    const key = row.plan_code ?? 'free';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  return NextResponse.json({
    windowDays: VALIDATION_WINDOW_DAYS,
    dauByFeature,
    funnel: { activated, trialing, subscribed },
    tierMix,
  });
}
