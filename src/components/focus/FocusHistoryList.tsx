'use client';

import type { FocusDayTotal } from '@/lib/focus-sessions';
import { formatDayLabel, formatMinutes } from '@/components/focus/focus-ui';

interface FocusHistoryListProps {
  readonly todayMinutes: number;
  readonly dailyCapMinutes: number;
  readonly days: readonly FocusDayTotal[];
}

export default function FocusHistoryList({ todayMinutes, dailyCapMinutes, days }: FocusHistoryListProps): React.ReactElement {
  return (
    <section aria-label="Historial de foco" className="space-y-3">
      <p className="text-base text-ink">
        Hoy, <span className="font-medium tabular-nums">{formatMinutes(todayMinutes)}</span>
        <span className="text-ink/60"> de {formatMinutes(dailyCapMinutes)} que cuentan</span>
      </p>
      <ul className="divide-y divide-ink/10 rounded-xl bg-field px-4">
        {days.map((day, index) => (
          <li key={day.date} className="flex items-center justify-between py-3 text-sm">
            <span className="text-ink">{formatDayLabel(day.date, index)}</span>
            <span className={`tabular-nums ${day.minutes > 0 ? 'text-ink' : 'text-ink/60'}`}>
              {day.minutes > 0 ? formatMinutes(day.minutes) : '—'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
