'use client';

import { useState, useEffect } from 'react';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import { logger } from '@/lib/logger';
import { computeSilentStreak, toLocalDateKey, type StreakStatus } from '@/utils/streak-helpers';

interface ActivityDay {
  date: string;
  count: number;
  hasDayPost: boolean;
  hasNightPost: boolean;
}

interface ActivityData {
  days: ActivityDay[];
  streak: number;
  streakStatus: StreakStatus;
  totalPosts: number;
  loading: boolean;
  streakStartDate: string | null;
}

/** Only for the session user's own activity: `userId` just enables the fetch. */
export const useActivityData = (userId: string | null): ActivityData => {
  const [data, setData] = useState<ActivityData>({
    days: [],
    streak: 0,
    streakStatus: 'none',
    totalPosts: 0,
    loading: true,
    streakStartDate: null
  });

  useEffect(() => {
    const fetchActivityData = async () => {
      if (!userId) {
        setData(prev => ({ ...prev, loading: false }));
        return;
      }

      try {
        const oneYearAgo = new Date();
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

        // Own entries (private ones included) come from the API: the anon key only sees public ones.
        const { entries: posts } = await fetchOwnEntries({ fields: 'dates', from: oneYearAgo });

        // Process posts into daily activity
        const activityMap = new Map<string, ActivityDay>();
        
        // Initialize all days for the last 365 days
        for (let i = 365; i >= 0; i--) {
          const date = new Date();
          date.setDate(date.getDate() - i);
          const dateStr = toLocalDateKey(date);
          
          activityMap.set(dateStr, {
            date: dateStr,
            count: 0,
            hasDayPost: false,
            hasNightPost: false
          });
        }


        // Populate with actual post data
        posts.forEach(post => {
          const dateStr = toLocalDateKey(new Date(post.fecha));
          const existing = activityMap.get(dateStr);
          
          if (existing) {
            existing.count++;
            if (post.franja === 'DIA') existing.hasDayPost = true;
            if (post.franja === 'NOCHE') existing.hasNightPost = true;
          }
        });

        const activeDates = new Set(
          Array.from(activityMap.values())
            .filter(day => day.count > 0)
            .map(day => day.date)
        );
        const streakResult = computeSilentStreak(activeDates, new Date());

        setData({
          days: Array.from(activityMap.values()),
          streak: streakResult.streak,
          streakStatus: streakResult.status,
          totalPosts: posts.length,
          loading: false,
          streakStartDate: streakResult.startDate
        });

      } catch (err) {
        logger.error('Unexpected error fetching activity data', { error: String(err) });
        setData(prev => ({ ...prev, loading: false, streakStartDate: null }));
      }
    };

    fetchActivityData();
  }, [userId]);

  return data;
};