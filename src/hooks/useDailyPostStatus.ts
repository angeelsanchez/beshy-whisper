'use client';

import { useState, useEffect } from 'react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import { logger } from '@/lib/logger';
import { isDaytimeHour } from '@/lib/theme';

const STATUS_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

interface DailyPostStatus {
  hasDayPost: boolean;
  hasNightPost: boolean;
  missingCount: number;
  contextualMissingCount: number; // Count based on current time of day
  loading: boolean;
}

export const useDailyPostStatus = (): DailyPostStatus => {
  const { session } = useAuthSession();
  const [status, setStatus] = useState<DailyPostStatus>({
    hasDayPost: false,
    hasNightPost: false,
    missingCount: 0,
    contextualMissingCount: 0,
    loading: true
  });

  useEffect(() => {
    const checkTodaysPosts = async () => {
      if (!session?.user?.id) {
        setStatus(prev => ({ ...prev, loading: false }));
        return;
      }

      try {
        // Use local timezone for day boundaries so "today" matches user's calendar day
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

        // Private whispers count too: the anon key can't see them, so read through the API.
        const { entries: todaysPosts } = await fetchOwnEntries({ fields: 'dates', from: startOfDay, to: endOfDay });

        const hasDayPost = todaysPosts.some(post => post.franja === 'DIA');
        const hasNightPost = todaysPosts.some(post => post.franja === 'NOCHE');
        
        // Calculate total missing count
        let missingCount = 0;
        if (!hasDayPost) missingCount++;
        if (!hasNightPost) missingCount++;

        // Calculate contextual missing count based on current time
        const hour = now.getHours();
        const isDay = isDaytimeHour(hour);
        
        let contextualMissingCount = 0;
        if (isDay) {
          // During day time, only show day post as missing if not done
          if (!hasDayPost) contextualMissingCount++;
        } else {
          // During night time, show both missing posts that haven't been done yet
          if (!hasDayPost) contextualMissingCount++;
          if (!hasNightPost) contextualMissingCount++;
        }

        setStatus({
          hasDayPost,
          hasNightPost,
          missingCount,
          contextualMissingCount,
          loading: false
        });

      } catch (err) {
        logger.error('Error checking daily posts', { error: String(err) });
        setStatus(prev => ({ ...prev, loading: false }));
      }
    };

    checkTodaysPosts();
    
    const interval = setInterval(checkTodaysPosts, STATUS_REFRESH_INTERVAL_MS);
    
    return () => clearInterval(interval);
  }, [session?.user?.id]);

  return status;
};