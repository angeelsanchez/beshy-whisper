'use client';

import { useState, useMemo } from 'react';
import HabitCard from './HabitCard';
import { HabitStatData } from '@/hooks/useHabitStats';
import { isDueToday as checkDueToday, getWeekCompletionCount } from '@/utils/habit-helpers';
import type { FrequencyMode } from '@/utils/habit-helpers';
import { Check, ChevronRight, Plus } from 'lucide-react';

interface Habit {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly color: string;
  readonly frequency_mode: FrequencyMode;
  readonly target_days: number[];
  readonly weekly_target: number | null;
  readonly tracking_type: 'binary' | 'quantity' | 'timer';
  readonly target_value: number | null;
  readonly unit: string | null;
  readonly icon: string | null;
}

interface HabitListProps {
  readonly habits: Habit[];
  readonly isCompleted: (habitId: string, date: string) => boolean;
  readonly getValue: (habitId: string, date: string) => number;
  readonly toggling: boolean;
  readonly stats: HabitStatData[];
  readonly today: string;
  readonly activeTimerHabitId: string | null;
  readonly elapsedSeconds: number;
  readonly onToggle: (habitId: string) => void;
  readonly onIncrement: (habitId: string, amount: number) => void;
  readonly onTimerStart: (habitId: string) => void;
  readonly onTimerStop: () => void;
  readonly onEdit: (habitId: string) => void;
  readonly onAdd: () => void;
  readonly completedDatesMap?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly linkedHabitIds?: ReadonlySet<string>;
}

function EmptyState({ onAdd }: { readonly onAdd: () => void }): React.ReactElement {
  return (
    <div className="py-6 space-y-3">
      <p className="text-sm text-ink/70">
        Aún no tienes hábitos. Elige los días y marca tu progreso.
      </p>
      <button
        onClick={onAdd}
        className="inline-flex items-center gap-2 py-2 text-sm font-medium text-ink transition-opacity active:opacity-60"
      >
        <Plus className="w-[18px] h-[18px]" strokeWidth={1.5} />
        Crear mi primer hábito
      </button>
    </div>
  );
}

function HabitCardList({
  habits,
  isCompleted,
  getValue,
  toggling,
  stats,
  isDueToday,
  today,
  activeTimerHabitId,
  elapsedSeconds,
  completedDatesMap,
  linkedHabitIds,
  onToggle,
  onIncrement,
  onTimerStart,
  onTimerStop,
  onEdit,
}: {
  readonly habits: Habit[];
  readonly isCompleted: (habitId: string, date: string) => boolean;
  readonly getValue: (habitId: string, date: string) => number;
  readonly toggling: boolean;
  readonly stats: HabitStatData[];
  readonly isDueToday: boolean;
  readonly today: string;
  readonly activeTimerHabitId: string | null;
  readonly elapsedSeconds: number;
  readonly completedDatesMap?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly linkedHabitIds?: ReadonlySet<string>;
  readonly onToggle: (habitId: string) => void;
  readonly onIncrement: (habitId: string, amount: number) => void;
  readonly onTimerStart: (habitId: string) => void;
  readonly onTimerStop: () => void;
  readonly onEdit: (habitId: string) => void;
}): React.ReactElement {
  return (
    <div className="divide-y divide-ink/10 border-y border-ink/10">
      {habits.map(habit => {
        const weekCount = habit.frequency_mode === 'weekly_count'
          ? getWeekCompletionCount(completedDatesMap?.get(habit.id) ?? new Set<string>())
          : undefined;
        return (
          <HabitCard
            key={habit.id}
            habit={habit}
            isCompleted={isCompleted(habit.id, today)}
            currentValue={getValue(habit.id, today)}
            toggling={toggling}
            stat={stats.find(s => s.habitId === habit.id)}
            isDueToday={isDueToday}
            isTimerRunning={activeTimerHabitId === habit.id}
            elapsedSeconds={activeTimerHabitId === habit.id ? elapsedSeconds : 0}
            weekCompletionCount={weekCount}
            hasActiveLink={linkedHabitIds?.has(habit.id) ?? false}
            onToggle={() => onToggle(habit.id)}
            onIncrement={(amount) => onIncrement(habit.id, amount)}
            onTimerStart={() => onTimerStart(habit.id)}
            onTimerStop={onTimerStop}
            onEdit={() => onEdit(habit.id)}
          />
        );
      })}
    </div>
  );
}

function OtherDaysSection({
  habits,
  isCompleted,
  getValue,
  toggling,
  stats,
  today,
  activeTimerHabitId,
  elapsedSeconds,
  completedDatesMap,
  linkedHabitIds,
  onToggle,
  onIncrement,
  onTimerStart,
  onTimerStop,
  onEdit,
}: {
  readonly habits: Habit[];
  readonly isCompleted: (habitId: string, date: string) => boolean;
  readonly getValue: (habitId: string, date: string) => number;
  readonly toggling: boolean;
  readonly stats: HabitStatData[];
  readonly today: string;
  readonly activeTimerHabitId: string | null;
  readonly elapsedSeconds: number;
  readonly completedDatesMap?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly linkedHabitIds?: ReadonlySet<string>;
  readonly onToggle: (habitId: string) => void;
  readonly onIncrement: (habitId: string, amount: number) => void;
  readonly onTimerStart: (habitId: string) => void;
  readonly onTimerStop: () => void;
  readonly onEdit: (habitId: string) => void;
}): React.ReactElement | null {
  const [showOtherDays, setShowOtherDays] = useState(false);

  if (habits.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        onClick={() => setShowOtherDays(prev => !prev)}
        aria-expanded={showOtherDays}
        className="flex items-center gap-1.5 py-1 text-meta font-medium transition-colors text-ink/70 hover:text-ink"
      >
        <ChevronRight
          className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none ${showOtherDays ? 'rotate-90' : ''}`}
          strokeWidth={1.5}
        />
        Otros días ({habits.length})
      </button>

      {showOtherDays && (
        <div className="mt-2">
          <HabitCardList
            habits={habits}
            isCompleted={isCompleted}
            getValue={getValue}
            toggling={toggling}
            stats={stats}
            isDueToday={false}
            today={today}
            activeTimerHabitId={activeTimerHabitId}
            elapsedSeconds={elapsedSeconds}
            completedDatesMap={completedDatesMap}
            linkedHabitIds={linkedHabitIds}
            onToggle={onToggle}
            onIncrement={onIncrement}
            onTimerStart={onTimerStart}
            onTimerStop={onTimerStop}
            onEdit={onEdit}
          />
        </div>
      )}
    </div>
  );
}

function CompletedBanner(): React.ReactElement {
  return (
    <p className="flex items-center gap-1.5 mt-3 text-sm font-medium text-ink">
      <Check className="w-[18px] h-[18px]" strokeWidth={1.5} />
      Día completado
    </p>
  );
}

export default function HabitList({
  habits,
  isCompleted,
  getValue,
  toggling,
  stats,
  today,
  activeTimerHabitId,
  elapsedSeconds,
  onToggle,
  onIncrement,
  onTimerStart,
  onTimerStop,
  onEdit,
  onAdd,
  completedDatesMap,
  linkedHabitIds,
}: HabitListProps): React.ReactElement {
  const now = useMemo(() => new Date(), []);

  const todayHabits = useMemo(() => habits.filter(h => {
    const dates = completedDatesMap?.get(h.id) ?? new Set<string>();
    return checkDueToday(h.frequency_mode, h.target_days, h.weekly_target, dates, now);
  }), [habits, completedDatesMap, now]);

  const otherHabits = useMemo(() => habits.filter(h => {
    const dates = completedDatesMap?.get(h.id) ?? new Set<string>();
    return !checkDueToday(h.frequency_mode, h.target_days, h.weekly_target, dates, now);
  }), [habits, completedDatesMap, now]);

  const completedCount = todayHabits.filter(h => isCompleted(h.id, today)).length;
  const totalTodayCount = todayHabits.length;
  const allCompleted = totalTodayCount > 0 && completedCount === totalTodayCount;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-heading font-semibold text-ink">
            Hoy
          </h2>
          {totalTodayCount > 0 && (
            <p className="text-meta mt-0.5 text-ink/70">
              {completedCount}/{totalTodayCount} completados
            </p>
          )}
        </div>
        <button
          onClick={onAdd}
          className="p-2 rounded-lg transition-opacity active:opacity-60 text-ink"
          aria-label="Nuevo hábito"
        >
          <Plus className="w-5 h-5" strokeWidth={1.5} />
        </button>
      </div>

      {habits.length === 0 ? (
        <EmptyState onAdd={onAdd} />
      ) : (
        <>
          {totalTodayCount === 0 ? (
            <p className="text-sm py-4 text-ink/70">
              No hay hábitos programados para hoy
            </p>
          ) : (
            <HabitCardList
              habits={todayHabits}
              isCompleted={isCompleted}
              getValue={getValue}
              toggling={toggling}
              stats={stats}
              isDueToday
              today={today}
              activeTimerHabitId={activeTimerHabitId}
              elapsedSeconds={elapsedSeconds}
              completedDatesMap={completedDatesMap}
              linkedHabitIds={linkedHabitIds}
              onToggle={onToggle}
              onIncrement={onIncrement}
              onTimerStart={onTimerStart}
              onTimerStop={onTimerStop}
              onEdit={onEdit}
            />
          )}

          <OtherDaysSection
            habits={otherHabits}
            isCompleted={isCompleted}
            getValue={getValue}
            toggling={toggling}
            stats={stats}
            today={today}
            activeTimerHabitId={activeTimerHabitId}
            elapsedSeconds={elapsedSeconds}
            completedDatesMap={completedDatesMap}
            linkedHabitIds={linkedHabitIds}
            onToggle={onToggle}
            onIncrement={onIncrement}
            onTimerStart={onTimerStart}
            onTimerStop={onTimerStop}
            onEdit={onEdit}
          />
        </>
      )}

      {allCompleted && <CompletedBanner />}
    </div>
  );
}
