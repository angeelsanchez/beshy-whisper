'use client';

import type { InitiativeDailyProgress } from '@/types/initiative';

interface InitiativeWeeklyGridProps {
  readonly weekly: ReadonlyArray<InitiativeDailyProgress>;
}

const DAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const FULL_RATE = 100;
const HIGH_RATE = 80;
const MID_RATE = 50;

function getDayLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  const dayIndex = d.getDay();
  const mapped = dayIndex === 0 ? 6 : dayIndex - 1;
  return DAY_LABELS[mapped] ?? '';
}

function getCircleColor(rate: number): string {
  if (rate >= FULL_RATE) return 'bg-ink';
  if (rate >= HIGH_RATE) return 'bg-ink/70';
  if (rate >= MID_RATE) return 'bg-ink/40';
  if (rate > 0) return 'bg-ink/20';
  return 'bg-ink/5';
}

function isToday(dateStr: string): boolean {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return dateStr === todayStr;
}

export default function InitiativeWeeklyGrid({
  weekly,
}: InitiativeWeeklyGridProps): React.ReactElement {
  const last7 = weekly.slice(-7);

  return (
    <div className="flex justify-between gap-1" role="group" aria-label="Progreso semanal">
      {last7.map(day => (
        <div key={day.date} className="flex flex-col items-center gap-1 flex-1 min-w-0">
          <span className="text-meta text-ink/70">{getDayLabel(day.date)}</span>
          <div
            className={`w-7 h-7 rounded-full ${getCircleColor(day.completion_rate)} ${
              isToday(day.date) ? 'ring-1 ring-ink ring-offset-2 ring-offset-canvas' : ''
            }`}
            aria-label={`${day.date}: ${day.completion_rate}%`}
          />
          <span className="text-meta tabular-nums text-ink/70">{day.completion_rate}%</span>
        </div>
      ))}
    </div>
  );
}
