'use client';

import { HabitStatData } from '@/hooks/useHabitStats';
import { Flame, Link2, Play, Square } from 'lucide-react';
import AppIcon from '@/components/AppIcon';
import { useTheme } from '@/context/ThemeContext';

interface HabitCardProps {
  readonly habit: {
    readonly id: string;
    readonly name: string;
    readonly color: string;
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

function getConsistencyStyle(
  completionRate: number,
  totalReps: number,
  isDay: boolean,
): { borderClass: string; opacityClass: string } {
  if (totalReps === 0) return { borderClass: '', opacityClass: '' };

  if (completionRate >= 80) {
    return {
      borderClass: isDay ? 'border-l-4 border-l-green-600/40' : 'border-l-4 border-l-green-400/40',
      opacityClass: '',
    };
  }

  if (completionRate < 50) {
    return {
      borderClass: isDay ? 'border-l-4 border-l-amber-500/40' : 'border-l-4 border-l-amber-400/40',
      opacityClass: 'opacity-75',
    };
  }

  return { borderClass: '', opacityClass: '' };
}

function getMilestoneIcon(milestone: string | null): string | null {
  if (milestone === '66_reps') return '★';
  if (milestone === '21_reps') return '◆';
  return null;
}

function BinaryToggle({
  isCompleted,
  toggling,
  color,
  onToggle,
}: {
  readonly isCompleted: boolean;
  readonly toggling: boolean;
  readonly color: string;
  readonly onToggle: () => void;
}): React.ReactElement {
  const uncheckedBorder = 'border-ink/30 hover:border-ink/60';
  const borderCls = isCompleted ? 'border-transparent' : uncheckedBorder;

  return (
    <button
      onClick={onToggle}
      disabled={toggling}
      className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-all duration-200 flex-shrink-0 ${
        toggling ? 'opacity-50 cursor-not-allowed' : 'active:scale-90'
      } ${borderCls}`}
      style={isCompleted ? { backgroundColor: color } : undefined}
      aria-label={isCompleted ? 'Desmarcar hábito' : 'Completar hábito'}
    >
      {isCompleted && (
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="white" viewBox="0 0 16 16">
          <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z"/>
        </svg>
      )}
    </button>
  );
}

function QuantityControls({
  currentValue,
  targetValue,
  unit,
  color,
  toggling,
  onIncrement,
}: {
  readonly currentValue: number;
  readonly targetValue: number;
  readonly unit: string;
  readonly color: string;
  readonly toggling: boolean;
  readonly onIncrement: (amount: number) => void;
}): React.ReactElement {
  const progressPct = Math.min((currentValue / Math.max(targetValue, 1)) * 100, 100);

  return (
    <div className="flex items-center gap-2 mt-1.5">
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-ink/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: color }}
          />
        </div>
        <span className="text-[10px] tabular-nums flex-shrink-0 text-ink/50">
          {currentValue}/{targetValue} {unit}
        </span>
      </div>

      <div className="flex gap-1 flex-shrink-0">
        <button
          onClick={() => onIncrement(-1)}
          disabled={toggling || currentValue <= 0}
          className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold transition-all ${
            toggling || currentValue <= 0
              ? 'opacity-30 cursor-not-allowed'
              : 'active:scale-90'
          } bg-ink/10 text-ink`}
          aria-label="Decrementar"
        >
          −
        </button>
        <button
          onClick={() => onIncrement(1)}
          disabled={toggling}
          className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold transition-all ${
            toggling ? 'opacity-30 cursor-not-allowed' : 'active:scale-90'
          } bg-ink/10 text-ink`}
          aria-label="Incrementar"
        >
          +
        </button>
      </div>
    </div>
  );
}

function formatTimerDisplay(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function TimerControls({
  currentValue,
  targetValue,
  unit,
  color,
  isRunning,
  elapsedSeconds,
  onStart,
  onStop,
}: {
  readonly currentValue: number;
  readonly targetValue: number;
  readonly unit: string;
  readonly color: string;
  readonly isRunning: boolean;
  readonly elapsedSeconds: number;
  readonly onStart: () => void;
  readonly onStop: () => void;
}): React.ReactElement {
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const displayValue = currentValue + elapsedMinutes;
  const progressPct = Math.min((displayValue / Math.max(targetValue, 1)) * 100, 100);

  return (
    <div className="flex items-center gap-2 mt-1.5">
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-ink/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: color }}
          />
        </div>
        <span className="text-[10px] tabular-nums flex-shrink-0 text-ink/50">
          {displayValue}/{targetValue} {unit}
        </span>
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {isRunning && (
          <span className="text-xs font-mono tabular-nums text-ink/70">
            {formatTimerDisplay(elapsedSeconds)}
          </span>
        )}
        <button
          onClick={isRunning ? onStop : onStart}
          className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm transition-all active:scale-90 ${
            isRunning
              ? 'bg-red-500/20 text-red-500'
              : 'bg-ink/10 text-ink'
          }`}
          aria-label={isRunning ? 'Detener temporizador' : 'Iniciar temporizador'}
        >
          {isRunning ? <Square className="w-3 h-3" fill="currentColor" /> : <Play className="w-3 h-3" fill="currentColor" />}
        </button>
      </div>
    </div>
  );
}

function StatsDisplay({
  completionRate,
  currentStreak,
}: {
  readonly completionRate: number;
  readonly currentStreak: number;
}): React.ReactElement {
  return (
    <div className="flex items-center gap-2.5 flex-shrink-0 text-[11px] tabular-nums text-ink/50">
      <span>{completionRate}%</span>
      {currentStreak > 0 && (
        <span className="flex items-center gap-0.5">
          <Flame className="w-3.5 h-3.5 text-orange-400" strokeWidth={2} />
          {currentStreak}
        </span>
      )}
    </div>
  );
}

function HabitIcon({ icon, fallback }: { readonly icon: string | null; readonly fallback: string }): React.ReactElement {
  return (
    <span className="flex-shrink-0 w-7 flex items-center justify-center">
      <AppIcon identifier={icon ?? fallback} type="habit" className="w-5 h-5" />
    </span>
  );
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
  const { isDay } = useTheme();
  const completionRate = stat?.completionRateWeekly ?? 0;
  const currentStreak = stat?.currentStreak ?? 0;
  const totalReps = stat?.totalRepetitions ?? 0;
  const milestone = stat?.milestone ?? null;
  const milestoneIcon = getMilestoneIcon(milestone);
  const { borderClass, opacityClass } = getConsistencyStyle(completionRate, totalReps, isDay);
  const isBinary = habit.tracking_type === 'binary';
  const isTimer = habit.tracking_type === 'timer';
  const targetValue = habit.target_value;
  const unit = habit.unit;
  const showValueControls = !isBinary && targetValue !== null && unit !== null;
  const isWeeklyCount = habit.frequency_mode === 'weekly_count';

  const iconFallback = isTimer ? 'timer' : 'activity';
  const milestoneRing = milestone === '66_reps'
    ? (isDay ? 'ring-1 ring-amber-500/40' : 'ring-1 ring-amber-400/30')
    : '';

  return (
    <div
      className={`p-3 rounded-xl transition-all duration-200 bg-ink/5 ${borderClass} ${opacityClass} ${
        !isDueToday ? 'opacity-50' : ''
      } ${milestoneRing}`}
    >
      <div className="flex items-center gap-3">
        {isBinary ? (
          <BinaryToggle
            isCompleted={isCompleted}
            toggling={toggling}
            color={habit.color}
            onToggle={onToggle}
          />
        ) : (
          <HabitIcon icon={habit.icon} fallback={iconFallback} />
        )}

        <button
          onClick={onEdit}
          className="flex-1 min-w-0 text-left text-ink"
        >
          <div className="flex items-center gap-1.5">
            {isBinary && habit.icon && (
              <AppIcon identifier={habit.icon} type="habit" className="w-4 h-4 flex-shrink-0" />
            )}
            <span
              className={`text-sm font-medium truncate ${isCompleted ? 'line-through opacity-60' : ''}`}
            >
              {habit.name}
            </span>
            {milestoneIcon && (
              <span className={`text-xs flex-shrink-0 ${milestone === '66_reps' ? 'text-amber-500' : 'text-blue-500'}`}>
                {milestoneIcon}
              </span>
            )}
            {stat?.hasProgression && stat.currentLevel !== null && stat.maxLevel !== null && (
              <span className={`text-[10px] tabular-nums px-1 py-0.5 rounded flex-shrink-0 ${
                isDay ? 'bg-blue-500/10 text-blue-700' : 'bg-blue-400/10 text-blue-400'
              }`}>
                Lv{stat.currentLevel}/{stat.maxLevel}
              </span>
            )}
            {hasActiveLink && (
              <Link2 className="w-3.5 h-3.5 flex-shrink-0 text-ink/40" strokeWidth={2} />
            )}
          </div>
        </button>

        <div className="flex items-center gap-2 flex-shrink-0">
          {isWeeklyCount && habit.weekly_target !== null && (
            <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-ink/10 text-ink/60">
              {weekCompletionCount ?? 0}/{habit.weekly_target} sem
            </span>
          )}
          <StatsDisplay
            completionRate={completionRate}
            currentStreak={currentStreak}
          />
        </div>
      </div>

      {showValueControls && (
        <div className="ml-10">
          {isTimer ? (
            <TimerControls
              currentValue={currentValue}
              targetValue={targetValue}
              unit={unit}
              color={habit.color}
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
              color={habit.color}
              toggling={toggling}
              onIncrement={onIncrement}
            />
          )}
        </div>
      )}
    </div>
  );
}
