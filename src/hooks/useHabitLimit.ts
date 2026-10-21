'use client';

import { useCallback, useEffect, useState } from 'react';
import { HABIT_LIMIT_ENDPOINT, parseHabitLimitStatus, type HabitLimitStatus } from '@/lib/habit-limit';
import { logger } from '@/lib/logger';

const HABITS_CHANGED_EVENT = 'habits-changed';

export interface HabitLimitState {
  /** `null` mientras carga o si la comprobación falla: entonces decide el servidor al crear. */
  readonly status: HabitLimitStatus | null;
  readonly loading: boolean;
  readonly refresh: () => Promise<void>;
}

/** Cupo de hábitos activos del usuario; se refresca cuando cambia la lista de hábitos. */
export function useHabitLimit(enabled: boolean = true): HabitLimitState {
  const [status, setStatus] = useState<HabitLimitStatus | null>(null);
  const [checked, setChecked] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch(HABIT_LIMIT_ENDPOINT, { cache: 'no-store' });
      setStatus(res.ok ? parseHabitLimitStatus(await res.json()) : null);
    } catch (error) {
      logger.warn('Could not check the habit limit', { detail: error instanceof Error ? error.message : String(error) });
      setStatus(null);
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const onChange = (): void => {
      void refresh();
    };
    window.addEventListener(HABITS_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(HABITS_CHANGED_EVENT, onChange);
  }, [enabled, refresh]);

  return { status, loading: enabled && !checked, refresh };
}
