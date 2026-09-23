import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { buildActiveDateSet, computeSilentStreak, type StreakResult } from '@/utils/streak-helpers';

export interface TodayPostsResult {
  readonly hasDayPost: boolean;
  readonly hasNightPost: boolean;
}

const NO_STREAK: StreakResult = { streak: 0, status: 'none', startDate: null, graceDates: [] };

export async function getUserStreakResult(userId: string, now: Date = new Date()): Promise<StreakResult> {
  try {
    const { data: entries, error } = await supabaseAdmin
      .from('entries')
      .select('fecha')
      .eq('user_id', userId)
      .eq('guest', false)
      .order('fecha', { ascending: false });

    if (error || !entries || entries.length === 0) {
      return NO_STREAK;
    }

    const activeDates = buildActiveDateSet(entries.map(entry => String(entry.fecha)));
    return computeSilentStreak(activeDates, now);
  } catch (error) {
    logger.error('Error calculating user streak', { detail: error instanceof Error ? error.message : String(error) });
    return NO_STREAK;
  }
}

export async function checkUserTodayPosts(userId: string): Promise<TodayPostsResult> {
  try {
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    const { data: entries, error } = await supabaseAdmin
      .from('entries')
      .select('franja')
      .eq('user_id', userId)
      .gte('fecha', startOfDay.toISOString())
      .lt('fecha', endOfDay.toISOString());

    if (error) {
      logger.error('Error checking today posts', { detail: error?.message || String(error) });
      return { hasDayPost: false, hasNightPost: false };
    }

    const hasDayPost = entries?.some(entry => entry.franja === 'DIA') || false;
    const hasNightPost = entries?.some(entry => entry.franja === 'NOCHE') || false;

    return { hasDayPost, hasNightPost };
  } catch (error) {
    logger.error('Error checking today posts', { detail: error instanceof Error ? error.message : String(error) });
    return { hasDayPost: false, hasNightPost: false };
  }
}
