'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useDailyPostStatus } from '@/hooks/useDailyPostStatus';
import { NIGHT_FRANJA_START_HOUR } from '@/lib/constants';

const CLOCK_REFRESH_MS = 60_000;

function isNightNow(): boolean {
  return new Date().getHours() >= NIGHT_FRANJA_START_HOUR;
}

/**
 * Open-loop cue (Zeigarnik): an unfinished evening reflection stays visible at
 * the top of the feed until it is written, instead of a push that nags.
 */
export default function NightReflectionCard() {
  const { isAuthenticated } = useAuthSession();
  const { hasNightPost, loading } = useDailyPostStatus();
  const [isNight, setIsNight] = useState<boolean>(isNightNow);

  useEffect(() => {
    const interval = setInterval(() => setIsNight(isNightNow()), CLOCK_REFRESH_MS);
    return () => clearInterval(interval);
  }, []);

  if (!isAuthenticated || loading || hasNightPost || !isNight) return null;

  return (
    <Link
      href="/create"
      data-testid="night-reflection-card"
      className="flex items-center justify-between gap-4 border-b border-ink/10 py-3 transition-opacity duration-150 active:opacity-60"
    >
      <span>
        <span className="block text-sm font-medium">Tu reflexión de hoy sigue abierta</span>
        <span className="block text-meta text-ink/60">
          Vacía lo que pesa antes de dormir. Dos líneas bastan.
        </span>
      </span>
      <span className="shrink-0 text-meta font-medium underline underline-offset-2">Escribir</span>
    </Link>
  );
}
