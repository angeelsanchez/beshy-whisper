'use client';

import { useMemo } from 'react';
import type { FocusDayTotal, FocusSessionView } from '@/lib/focus-sessions';
import { buildDayLine, buildsByDay } from '@/lib/build-targets';
import { formatDayLabel, formatMinutes } from '@/components/focus/focus-ui';

interface FocusHistoryListProps {
  readonly todayMinutes: number;
  readonly dailyCapMinutes: number;
  readonly days: readonly FocusDayTotal[];
  readonly sessions?: readonly FocusSessionView[];
}

export default function FocusHistoryList({ todayMinutes, dailyCapMinutes, days, sessions = [] }: FocusHistoryListProps): React.ReactElement {
  const builds = useMemo(() => buildsByDay(sessions), [sessions]);

  return (
    <section aria-label="Historial de foco" className="space-y-3">
      <p className="text-base text-ink">
        Hoy, <span className="font-medium tabular-nums">{formatMinutes(todayMinutes)}</span>
        <span className="text-ink/60"> de {formatMinutes(dailyCapMinutes)} que cuentan</span>
      </p>
      <ul className="divide-y divide-ink/10 rounded-xl bg-field px-4">
        {days.map((day, index) => {
          const entries = builds.get(day.date) ?? [];
          return (
            <li key={day.date} className="space-y-1 py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink">{formatDayLabel(day.date, index)}</span>
                <span className={`tabular-nums ${day.minutes > 0 ? 'text-ink' : 'text-ink/60'}`}>
                  {day.minutes > 0 ? formatMinutes(day.minutes) : '—'}
                </span>
              </div>
              {entries.map((entry) => (
                <p key={entry.kind} className="text-meta tabular-nums text-ink/60">
                  {buildDayLine(entry)}
                </p>
              ))}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
