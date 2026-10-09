'use client';

import { HabitStatData } from '@/hooks/useHabitStats';
import { Link2, Play, Square } from 'lucide-react';
import HabitCheck from '@/components/HabitCheck';
import AppIcon from '@/components/AppIcon';

interface HabitCardProps {
  readonly habit: {
    readonly id: string;
    readonly name: string;
    readonly frequency_mode: 'specific_days' | 'weekly_count';
    readonly target_days: number[];
    readonly weekly_target: number | null;
    readonly tracking_type: 'binary' | 'quantity' | 'timer';
    readonly target_value: number | null;
    readonly unit: string | null;
    readonly icon: string | null;
  };
  readonly isCompleted: boolean;
  readonly currentValue: number;
  readonly toggling: boolean;
  readonly stat?: HabitStatData;
  readonly isDueToday?: boolean;
  readonly isTimerRunning?: boolean;
  readonly elapsedSeconds?: number;
  readonly weekCompletionCount?: number;
  readonly hasActiveLink?: boolean;
  readonly onToggle: () => void;
  readonly onIncrement: (amount: number) => void;
  readonly onTimerStart?: () => void;
  readonly onTimerStop?: () => void;
  readonly onEdit: () => void;
}

const SECONDS_PER_MINUTE = 60;
const STAT_SEPARATOR = ' · ';

function getMilestoneLabel(milestone: string | null): string | null {
  if (milestone === '66_reps') return '66 repeticiones';
  if (milestone === '21_reps') return '21 repeticiones';
  return null;
}

function formatStreak(days: number): string {
  return `Racha: ${days} ${days === 1 ? 'día' : 'días'}`;
}

function ProgressBar({ percent }: { readonly percent: number }): React.ReactElement {
  return (
    <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-ink/10">
      <div
        className="h-full rounded-full bg-ink transition-[width] duration-200 motion-reduce:transition-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

const STEP_BUTTON_CLASS =
  'w-8 h-8 rounded-lg border border-ink/20 flex items-center justify-center text-sm font-medium text-ink transition-opacity active:opacity-60 disabled:opacity-40';

function QuantityControls({
  currentValue,
  targetValue,
  unit,
  toggling,
  onIncrement,
}: {
  readonly currentValue: number;
  readonly targetValue: number;
  readonly unit: string;
  readonly toggling: boolean;
  readonly onIncrement: (amount: number) => void;
}): React.ReactElement {
  const progressPct = Math.min((currentValue / Math.max(targetValue, 1)) * 100, 100);

  return (
    <div className="flex items-center gap-3 mt-2">
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <ProgressBar percent={progressPct} />
        <span className="text-meta tabular-nums flex-shrink-0 text-ink/70">
          {currentValue}/{targetValue} {unit}
        </span>
      </div>

      <div className="flex gap-1 flex-shrink-0">
        <button
          onClick={() => onIncrement(-1)}
          disabled={toggling || currentValue <= 0}
          className={STEP_BUTTON_CLASS}
          aria-label="Decrementar"
        >
          −
        </button>
        <button
          onClick={() => onIncrement(1)}
          disabled={toggling}
          className={STEP_BUTTON_CLASS}
          aria-label="Incrementar"
        >
          +
        </button>
      </div>
    </div>
  );
}

function formatTimerDisplay(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const secs = totalSeconds % SECONDS_PER_MINUTE;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function TimerControls({
  currentValue,
  targetValue,
  unit,
  isRunning,
  elapsedSeconds,
  onStart,
  onStop,
}: {
  readonly currentValue: number;
  readonly targetValue: number;
  readonly unit: string;
  readonly isRunning: boolean;
  readonly elapsedSeconds: number;
  readonly onStart: () => void;
  readonly onStop: () => void;
}): React.ReactElement {
  const elapsedMinutes = Math.floor(elapsedSeconds / SECONDS_PER_MINUTE);
  const displayValue = currentValue + elapsedMinutes;
  const progressPct = Math.min((displayValue / Math.max(targetValue, 1)) * 100, 100);

  return (
    <div className="flex items-center gap-3 mt-2">
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <ProgressBar percent={progressPct} />
        <span className="text-meta tabular-nums flex-shrink-0 text-ink/70">
          {displayValue}/{targetValue} {unit}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {isRunning && (
          <span className="text-meta font-mono tabular-nums text-ink/70">
            {formatTimerDisplay(elapsedSeconds)}
          </span>
        )}
        <button
          onClick={isRunning ? onStop : onStart}
          className={`${STEP_BUTTON_CLASS} ${isRunning ? 'bg-ink text-canvas border-ink' : ''}`}
          aria-label={isRunning ? 'Detener temporizador' : 'Iniciar temporizador'}
        >
          {isRunning
            ? <Square className="w-3.5 h-3.5" fill="currentColor" strokeWidth={1.5} />
            : <Play className="w-3.5 h-3.5" fill="currentColor" strokeWidth={1.5} />}
        </button>
      </div>
    </div>
  );
}

function buildMetaLine({
  stat,
  isWeeklyCount,
  weeklyTarget,
  weekCompletionCount,
}: {
  readonly stat?: HabitStatData;
  readonly isWeeklyCount: boolean;
  readonly weeklyTarget: number | null;
  readonly weekCompletionCount?: number;
}): string {
  const parts: string[] = [];
  if (isWeeklyCount && weeklyTarget !== null) {
    parts.push(`${weekCompletionCount ?? 0}/${weeklyTarget} sem`);
  }
  parts.push(`${stat?.completionRateWeekly ?? 0}%`);
  const streak = stat?.currentStreak ?? 0;
  if (streak > 0) parts.push(formatStreak(streak));
  if (stat?.hasProgression && stat.currentLevel !== null && stat.maxLevel !== null) {
    parts.push(`Nivel ${stat.currentLevel}/${stat.maxLevel}`);
  }
  const milestone = getMilestoneLabel(stat?.milestone ?? null);
  if (milestone) parts.push(milestone);
  return parts.join(STAT_SEPARATOR);
}

export default function HabitCard({
  habit,
  isCompleted,
  currentValue,
  toggling,
  stat,
  isDueToday = true,
  isTimerRunning = false,
  elapsedSeconds = 0,
  weekCompletionCount,
  hasActiveLink = false,
  onToggle,
  onIncrement,
  onTimerStart,
  onTimerStop,
  onEdit,
}: HabitCardProps): React.ReactElement {
  const isBinary = habit.tracking_type === 'binary';
  const isTimer = habit.tracking_type === 'timer';
  const targetValue = habit.target_value;
  const unit = habit.unit;
  const showValueControls = !isBinary && targetValue !== null && unit !== null;
  const iconIdentifier = habit.icon ?? (isTimer ? 'timer' : 'activity');

  const metaLine = buildMetaLine({
    stat,
    isWeeklyCount: habit.frequency_mode === 'weekly_count',
    weeklyTarget: habit.weekly_target,
    weekCompletionCount,
  });

  return (
    <div className={`py-3 ${isDueToday ? '' : 'opacity-60'}`}>
      <div className="flex items-center gap-3">
        {isBinary ? (
          <HabitCheck checked={isCompleted} disabled={toggling} onToggle={onToggle} />
        ) : (
          <span className="flex-shrink-0 w-9 flex items-center justify-center text-ink">
            <AppIcon identifier={iconIdentifier} type="habit" className="w-5 h-5" />
          </span>
        )}

        <button
          onClick={onEdit}
          className="flex-1 min-w-0 text-left text-ink transition-opacity active:opacity-60"
        >
          <span className="flex items-center gap-2">
            {isBinary && habit.icon && (
              <AppIcon identifier={habit.icon} type="habit" className="w-[18px] h-[18px] flex-shrink-0" />
            )}
            <span className={`text-sm font-medium truncate ${isCompleted ? 'line-through text-ink/70' : ''}`}>
              {habit.name}
            </span>
            {hasActiveLink && (
              <Link2
                className="w-3.5 h-3.5 flex-shrink-0 text-ink/70"
                strokeWidth={1.5}
                aria-label="Hábito vinculado"
              />
            )}
          </span>
          <span className="block text-meta tabular-nums text-ink/70 truncate">
            {metaLine}
          </span>
        </button>
      </div>

      {showValueControls && (
        <div className="ml-12">
          {isTimer ? (
            <TimerControls
              currentValue={currentValue}
              targetValue={targetValue}
              unit={unit}
              isRunning={isTimerRunning}
              elapsedSeconds={elapsedSeconds}
              onStart={onTimerStart ?? (() => {})}
              onStop={onTimerStop ?? (() => {})}
            />
          ) : (
            <QuantityControls
              currentValue={currentValue}
              targetValue={targetValue}
              unit={unit}
              toggling={toggling}
              onIncrement={onIncrement}
            />
          )}
        </div>
      )}
    </div>
  );
}
