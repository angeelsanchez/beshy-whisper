'use client';

import { useState, useEffect } from 'react';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import type { OwnEntryFranja } from '@/lib/own-entries';
import { logger } from '@/lib/logger';

interface Memory {
  readonly id: string;
  readonly mensaje: string;
  readonly fecha: string;
  readonly franja: OwnEntryFranja;
  readonly mood: string | null;
}

export interface MemoryGroup {
  readonly label: string;
  readonly monthsAgo: number;
  readonly memories: readonly Memory[];
}

interface UseOnThisDayResult {
  readonly groups: readonly MemoryGroup[];
  readonly loading: boolean;
}

function subtractMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() - months);
  if (result.getDate() !== date.getDate()) {
    result.setDate(0);
  }
  return result;
}

function formatLabel(months: number): string {
  if (months === 1) return 'Hace 1 mes';
  if (months < 12) return `Hace ${months} meses`;
  const years = Math.floor(months / 12);
  if (years === 1) return 'Hace 1 año';
  return `Hace ${years} años`;
}

const PERIODS = [1, 3, 6, 12, 24];
/** Tope de recuerdos por día: hay como mucho un whisper de día, uno de noche y uno semanal. */
const MAX_MEMORIES_PER_DAY = 10;

/** Recuerdos propios (privados incluidos: suelen serlo) de hace `months` meses. */
async function fetchPeriod(today: Date, months: number): Promise<MemoryGroup | null> {
  const targetDate = subtractMonths(today, months);
  const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  const endOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate() + 1);

  try {
    const { entries } = await fetchOwnEntries({
      fields: 'memories',
      from: startOfDay,
      to: endOfDay,
      limit: MAX_MEMORIES_PER_DAY,
    });
    if (entries.length === 0) return null;
    const memories: Memory[] = entries.map(({ id, mensaje, fecha, franja, mood }) => ({ id, mensaje, fecha, franja, mood }));
    return { label: formatLabel(months), monthsAgo: months, memories };
  } catch (err) {
    logger.warn('Error fetching On This Day memories', { detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

/** Only for the session user's own memories: `userId` just enables the fetch. */
export function useOnThisDay(userId: string | null | undefined): UseOnThisDayResult {
  const [groups, setGroups] = useState<readonly MemoryGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setGroups([]);
      setLoading(false);
      return;
    }

    let cancelled = false;

    const fetchMemories = async (): Promise<void> => {
      setLoading(true);

      const today = new Date();
      const perPeriod = await Promise.all(PERIODS.map((months) => fetchPeriod(today, months)));

      if (!cancelled) {
        setGroups(perPeriod.filter((group): group is MemoryGroup => group !== null));
        setLoading(false);
      }
    };

    fetchMemories();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  return { groups, loading };
}
