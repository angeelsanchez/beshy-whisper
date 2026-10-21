'use client';

import { useState, useCallback } from 'react';
import type { Habit } from '@/hooks/useHabits';
import type { HabitStatData } from '@/hooks/useHabitStats';
import HabitCard from './HabitCard';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { getWeekCompletionCount } from '@/utils/habit-helpers';
import UpgradePrompt from '@/components/UpgradePrompt';
import { useHabitLimit } from '@/hooks/useHabitLimit';
import { getHabitLimitMessage, getHabitLimitTitle, isHabitLimitReached } from '@/lib/habit-limit';

interface HabitTrackerTabProps {
  readonly habits: readonly Habit[];
  readonly stats: readonly HabitStatData[];
  readonly isCompleted: (habitId: string, date: string) => boolean;
  readonly getValue: (habitId: string, date: string) => number;
  readonly toggling: boolean;
  readonly today: string;
  readonly activeTimerHabitId: string | null;
  readonly elapsedSeconds: number;
  readonly completedMap: ReadonlyMap<string, ReadonlySet<string>>;
  readonly onToggle: (habitId: string, date?: string) => void;
  readonly onIncrement: (habitId: string, amount: number, date?: string) => void;
  readonly onTimerStart: (habitId: string) => void;
  readonly onTimerStop: () => void;
  readonly onEdit: (habitId: string) => void;
  readonly onAdd: () => void;
}

export default function HabitTrackerTab({
  habits,
  stats,
  isCompleted,
  getValue,
  toggling,
  today,
  activeTimerHabitId,
  elapsedSeconds,
  completedMap,
  onToggle,
  onIncrement,
  onTimerStart,
  onTimerStop,
  onEdit,
  onAdd,
}: HabitTrackerTabProps): React.ReactElement {
  const [displayDate, setDisplayDate] = useState(today);
  const { status: limitStatus } = useHabitLimit();
  const [limitPromptOpen, setLimitPromptOpen] = useState(false);
  const limitMax = limitStatus?.max ?? null;

  // The plan quota is checked before the wizard opens, not after three steps of work.
  const handleAdd = useCallback(() => {
    if (isHabitLimitReached(limitStatus, habits.length)) {
      setLimitPromptOpen(true);
      return;
    }
    onAdd();
  }, [limitStatus, habits.length, onAdd]);

  const parseDate = (dateStr: string) => {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
  };

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handlePrevDay = useCallback(() => {
    const date = parseDate(displayDate);
    date.setDate(date.getDate() - 1);
    setDisplayDate(formatDate(date));
  }, [displayDate]);

  const handleNextDay = useCallback(() => {
    const date = parseDate(displayDate);
    date.setDate(date.getDate() + 1);
    if (formatDate(date) <= today) {
      setDisplayDate(formatDate(date));
    }
  }, [displayDate, today]);

  const dailyHabits = habits.filter((_) => _.frequency === 'daily');
  const weeklyHabits = habits.filter((_) => _.frequency === 'weekly');

  const renderCard = (habit: Habit, weekCount?: number): React.ReactElement => (
    <HabitCard
      key={habit.id}
      habit={habit}
      stat={stats.find(s => s.habitId === habit.id)}
      isCompleted={isCompleted(habit.id, displayDate)}
      currentValue={getValue(habit.id, displayDate)}
      toggling={toggling}
      isTimerRunning={activeTimerHabitId === habit.id}
      elapsedSeconds={elapsedSeconds}
      weekCompletionCount={weekCount}
      onToggle={() => onToggle(habit.id, displayDate)}
      onIncrement={amount => onIncrement(habit.id, amount, displayDate)}
      onTimerStart={() => onTimerStart(habit.id)}
      onTimerStop={onTimerStop}
      onEdit={() => onEdit(habit.id)}
    />
  );

  const isAtToday = displayDate >= today;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={handlePrevDay}
          aria-label="Día anterior"
          className="p-2 rounded-lg transition-opacity active:opacity-60"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={1.5} />
        </button>

        <p className="flex-1 text-center text-sm font-medium text-ink first-letter:uppercase">
          {parseDate(displayDate).toLocaleDateString('es-ES', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}
        </p>

        <button
          onClick={handleNextDay}
          disabled={isAtToday}
          aria-label="Día siguiente"
          className="p-2 rounded-lg transition-opacity active:opacity-60 disabled:opacity-40"
        >
          <ChevronRight className="w-5 h-5" strokeWidth={1.5} />
        </button>
      </div>

      {dailyHabits.length > 0 && (
        <section>
          <h3 className="text-meta font-medium text-ink/70 pb-1">
            Hábitos diarios
          </h3>
          <div className="divide-y divide-ink/10 rounded-xl bg-field px-3">
            {dailyHabits.map(habit => renderCard(habit))}
          </div>
        </section>
      )}

      {weeklyHabits.length > 0 && (
        <section>
          <h3 className="text-meta font-medium text-ink/70 pb-1">
            Hábitos semanales
          </h3>
          <div className="divide-y divide-ink/10 rounded-xl bg-field px-3">
            {weeklyHabits.map(habit => renderCard(
              habit,
              habit.frequency_mode === 'weekly_count'
                ? getWeekCompletionCount(completedMap.get(habit.id) ?? new Set<string>())
                : undefined,
            ))}
          </div>
        </section>
      )}

      {habits.length === 0 && (
        <p className="text-sm text-ink/70">Aún no tienes hábitos.</p>
      )}

      <button
        type="button"
        onClick={handleAdd}
        className="inline-flex items-center gap-2 py-2 text-sm font-medium text-ink/70 transition-colors hover:text-ink active:opacity-60"
      >
        <Plus className="w-[18px] h-[18px]" strokeWidth={1.5} />
        Nuevo hábito
      </button>

      <UpgradePrompt
        open={limitPromptOpen}
        onClose={() => setLimitPromptOpen(false)}
        title={getHabitLimitTitle(limitMax)}
        message={getHabitLimitMessage(limitMax)}
      />
    </div>
  );
}
