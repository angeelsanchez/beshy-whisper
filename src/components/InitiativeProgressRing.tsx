'use client';

import { useMemo } from 'react';

interface InitiativeProgressRingProps {
  readonly completedCount: number;
  readonly totalParticipants: number;
  readonly color?: string;
  readonly icon?: string | null;
  readonly size?: number;
  readonly isDay?: boolean;
}

const STROKE_RATIO = 0.06;
const HIGH_RATE = 67;
const MID_RATE = 34;

function getProgressOpacityClass(rate: number): string {
  if (rate >= HIGH_RATE) return 'text-ink';
  if (rate >= MID_RATE) return 'text-ink/70';
  return 'text-ink/40';
}

export default function InitiativeProgressRing({
  completedCount,
  totalParticipants,
  size = 160,
}: InitiativeProgressRingProps): React.ReactElement {
  const rate = totalParticipants > 0
    ? Math.round((completedCount / totalParticipants) * 100)
    : 0;

  const { radius, circumference, strokeDashoffset, strokeWidth } = useMemo(() => {
    const sw = size * STROKE_RATIO;
    const r = (size - sw * 2) / 2;
    const c = 2 * Math.PI * r;
    const clampedRate = Math.min(Math.max(rate, 0), 100);
    return { radius: r, circumference: c, strokeDashoffset: c * (1 - clampedRate / 100), strokeWidth: sw };
  }, [size, rate]);

  const center = size / 2;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={rate}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Progreso comunitario: ${completedCount} de ${totalParticipants} (${rate}%)`}
    >
      <svg
        width={size}
        height={size}
        className="absolute inset-0"
        style={{ transform: 'rotate(-90deg)' }}
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          className="stroke-ink/10"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          className={`${getProgressOpacityClass(rate)} transition-[stroke-dashoffset] duration-200`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>

      <div className="flex flex-col items-center justify-center z-10 gap-0.5 text-ink">
        <span className="font-semibold tabular-nums" style={{ fontSize: size * 0.15 }}>
          {completedCount}/{totalParticipants}
        </span>
        <span className="tabular-nums text-ink/70" style={{ fontSize: size * 0.09 }}>
          {rate}%
        </span>
      </div>
    </div>
  );
}
