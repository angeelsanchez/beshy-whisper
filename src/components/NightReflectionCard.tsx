'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Moon } from 'lucide-react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useDailyPostStatus } from '@/hooks/useDailyPostStatus';
import { NIGHT_FRANJA_START_HOUR } from '@/lib/constants';

const CLOCK_REFRESH_MS = 60_000;

interface NightReflectionCardProps {
  readonly isDay: boolean;
}

function isNightNow(): boolean {
  return new Date().getHours() >= NIGHT_FRANJA_START_HOUR;
}

/**
 * Open-loop cue (Zeigarnik): an unfinished evening reflection stays visible at
 * the top of the feed until it is written, instead of a push that nags.
 */
export default function NightReflectionCard({ isDay }: NightReflectionCardProps) {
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
      className={`mb-6 flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors ${
        isDay
          ? 'border-[#4A2E1B]/15 bg-[#4A2E1B]/5 hover:bg-[#4A2E1B]/10'
          : 'border-[#F5F0E1]/15 bg-[#F5F0E1]/5 hover:bg-[#F5F0E1]/10'
      }`}
    >
      <Moon className="w-5 h-5 mt-0.5 shrink-0" strokeWidth={2} />
      <span>
        <span className="block text-sm font-semibold">Tu reflexión de hoy sigue abierta</span>
        <span className="block text-xs opacity-70">
          Vacía lo que pesa antes de dormir. Dos líneas bastan.
        </span>
      </span>
    </Link>
  );
}
