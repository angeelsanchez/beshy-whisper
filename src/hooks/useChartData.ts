'use client';

import { useState, useEffect, useMemo } from 'react';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import type { OwnActivityEntry } from '@/lib/own-entries';
import { logger } from '@/lib/logger';
import { MOOD_VALUES, type Mood } from '@/types/mood';
import { getStartOfWeek } from '@/utils/date-helpers';

export interface WeeklyPostData {
  readonly week: string;
  readonly count: number;
}

export interface MoodCount {
  readonly mood: Mood;
  readonly count: number;
}

export interface DailyMood {
  readonly date: string;
  readonly mood: Mood;
  readonly count: number;
}

export interface WeeklyObjectivesRate {
  readonly week: string;
  readonly rate: number;
}

function getWeekLabel(date: Date): string {
  const day = date.getDate();
  const month = date.toLocaleDateString('es-ES', { month: 'short' });
  return `${day} ${month}`;
}

const DAYS_PER_WEEK = 7;

function getWeekStart(date: Date, weeksAgo: number): Date {
  const result = getStartOfWeek(date);
  result.setDate(result.getDate() - weeksAgo * DAYS_PER_WEEK);
  return result;
}

const CHART_WEEKS = 12;

interface OwnActivityState {
  readonly entries: readonly OwnActivityEntry[];
  readonly windowStart: string | null;
  readonly loading: boolean;
}

/**
 * Own entries (private ones included) for the stats charts, via the API: the
 * anon key only sees public entries. The server clips `from` to the plan's
 * stats window (30 days / 12 months / full history) and reports it back.
 */
function useOwnActivity(userId: string | null | undefined, weeksBack: number | null): OwnActivityState {
  const [state, setState] = useState<OwnActivityState>({ entries: [], windowStart: null, loading: true });

  useEffect(() => {
    if (!userId) {
      setState({ entries: [], windowStart: null, loading: false });
      return;
    }
    let cancelled = false;

    const load = async (): Promise<void> => {
      try {
        const from = weeksBack === null ? undefined : getWeekStart(new Date(), weeksBack);
        const { entries, windowStart } = await fetchOwnEntries({ fields: 'activity', from });
        if (!cancelled) setState({ entries, windowStart, loading: false });
      } catch (err) {
        logger.warn('Error fetching own activity for charts', { detail: err instanceof Error ? err.message : String(err) });
        if (!cancelled) setState({ entries: [], windowStart: null, loading: false });
      }
    };

    load();
    return () => { cancelled = true; };
  }, [userId, weeksBack]);

  return state;
}

export function usePostingFrequency(userId: string | null | undefined): {
  data: readonly WeeklyPostData[];
  loading: boolean;
  windowStart: string | null;
} {
  const { entries: raw, windowStart, loading } = useOwnActivity(userId, CHART_WEEKS);

  const data = useMemo(() => {
    const now = new Date();
    const weeks: WeeklyPostData[] = [];

    for (let i = CHART_WEEKS - 1; i >= 0; i--) {
      const weekStart = getWeekStart(now, i);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);

      const count = raw.filter((e) => {
        const d = new Date(e.fecha);
        return d >= weekStart && d < weekEnd;
      }).length;

      weeks.push({ week: getWeekLabel(weekStart), count });
    }

    return weeks;
  }, [raw]);

  return { data, loading, windowStart };
}

export function useMoodDistribution(userId: string | null | undefined): {
  data: readonly MoodCount[];
  loading: boolean;
  windowStart: string | null;
} {
  const { entries: raw, windowStart, loading } = useOwnActivity(userId, null);

  const data = useMemo(() => {
    const counts = new Map<Mood, number>();
    for (const entry of raw) {
      if (entry.mood && MOOD_VALUES.includes(entry.mood as Mood)) {
        const mood = entry.mood as Mood;
        counts.set(mood, (counts.get(mood) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([mood, count]) => ({ mood, count }))
      .sort((a, b) => b.count - a.count);
  }, [raw]);

  return { data, loading, windowStart };
}

export function useObjectivesRate(userId: string | null | undefined): {
  data: readonly WeeklyObjectivesRate[];
  loading: boolean;
  windowStart: string | null;
} {
  const { entries, windowStart, loading } = useOwnActivity(userId, CHART_WEEKS);
  const raw = useMemo(() => entries.flatMap((entry) => entry.objectives), [entries]);

  const data = useMemo(() => {
    const now = new Date();
    const weeks: WeeklyObjectivesRate[] = [];

    for (let i = CHART_WEEKS - 1; i >= 0; i--) {
      const weekStart = getWeekStart(now, i);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);

      const weekObjectives = raw.filter((o) => {
        const d = new Date(o.created_at);
        return d >= weekStart && d < weekEnd;
      });

      const total = weekObjectives.length;
      const done = weekObjectives.filter((o) => o.done).length;
      const rate = total > 0 ? Math.round((done / total) * 100) : 0;

      weeks.push({ week: getWeekLabel(weekStart), rate });
    }

    return weeks;
  }, [raw]);

  return { data, loading, windowStart };
}
