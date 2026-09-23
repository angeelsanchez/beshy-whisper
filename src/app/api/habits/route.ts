import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { createHabitSchema, derivedFromTargetDays } from '@/lib/schemas/habits';
import { logger } from '@/lib/logger';
import { getMaxActiveHabits } from '@/lib/entitlements';
import { track } from '@/lib/product-events';

const MAX_HABITS_PER_USER = 20;

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: habits, error } = await supabaseAdmin
      .from('habits')
      .select('*')
      .eq('user_id', session.user.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      logger.error('Error fetching habits', { detail: error.message });
      return NextResponse.json({ error: 'Failed to fetch habits' }, { status: 500 });
    }

    return NextResponse.json({ habits: habits ?? [] });
  } catch (error) {
    logger.error('Error in habits GET', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createHabitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { count, error: countError } = await supabaseAdmin
      .from('habits')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', session.user.id)
      .eq('is_active', true);

    if (countError) {
      logger.error('Error counting habits', { detail: countError.message });
      return NextResponse.json({ error: 'Failed to create habit' }, { status: 500 });
    }

    if ((count ?? 0) >= MAX_HABITS_PER_USER) {
      return NextResponse.json(
        { error: `Maximum ${MAX_HABITS_PER_USER} active habits allowed` },
        { status: 400 }
      );
    }

    const maxActiveHabits = await getMaxActiveHabits(session.user.id);
    if ((count ?? 0) >= maxActiveHabits) {
      await track(session.user.id, 'paywall_viewed', { feature: 'habits_limit' });
      return NextResponse.json(
        {
          error: `El plan Base permite hasta ${maxActiveHabits} hábitos activos. Mejora tu plan para crear más.`,
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    const { name, description, targetDays, color, trackingType, targetValue, unit, icon, category, reminderTime, frequencyMode, weeklyTarget, ifThenCue, ifThenAction } = parsed.data;
    const sorted = [...targetDays].sort((a, b) => a - b);
    const { frequency, targetDaysPerWeek } = derivedFromTargetDays(sorted);

    const { data: habit, error: insertError } = await supabaseAdmin
      .from('habits')
      .insert({
        user_id: session.user.id,
        name,
        description: description ?? null,
        frequency,
        target_days_per_week: frequencyMode === 'weekly_count' ? (weeklyTarget ?? targetDaysPerWeek) : targetDaysPerWeek,
        target_days: sorted,
        color,
        tracking_type: trackingType,
        target_value: trackingType === 'quantity' || trackingType === 'timer' ? targetValue : null,
        unit: trackingType === 'quantity' || trackingType === 'timer' ? unit : null,
        icon: icon ?? null,
        category: category ?? null,
        reminder_time: reminderTime ?? null,
        frequency_mode: frequencyMode,
        weekly_target: frequencyMode === 'weekly_count' ? weeklyTarget : null,
        if_then_cue: ifThenCue ?? null,
        if_then_action: ifThenAction ?? null,
      })
      .select()
      .single();

    if (insertError) {
      logger.error('Error creating habit', { detail: insertError.message });
      return NextResponse.json({ error: 'Failed to create habit' }, { status: 500 });
    }

    logger.info('Habit created', { userId: session.user.id, habitId: habit.id });
    await track(session.user.id, 'habit_created', { frequency, trackingType });
    return NextResponse.json({ habit }, { status: 201 });
  } catch (error) {
    logger.error('Error in habits POST', { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
