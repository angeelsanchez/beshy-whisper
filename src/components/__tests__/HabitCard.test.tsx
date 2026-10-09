import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HabitStatData } from '@/hooks/useHabitStats';
import HabitCard from '../HabitCard';

vi.mock('@/components/AppIcon', () => ({
  default: ({ identifier }: { identifier: string }) => <span data-testid="icon">{identifier}</span>,
}));

const habit = {
  id: 'h1',
  name: 'Leer',
  frequency_mode: 'specific_days' as const,
  target_days: [0, 1, 2, 3, 4, 5, 6],
  weekly_target: null,
  tracking_type: 'binary' as const,
  target_value: null,
  unit: null,
  icon: null,
};

const baseProps = {
  habit,
  isCompleted: false,
  currentValue: 0,
  toggling: false,
  onToggle: vi.fn(),
  onIncrement: vi.fn(),
  onEdit: vi.fn(),
};

function makeStat(overrides: Partial<HabitStatData>): HabitStatData {
  return {
    habitId: 'h1',
    habitName: 'Leer',
    trackingType: 'binary',
    targetValue: null,
    unit: null,
    frequencyMode: 'specific_days',
    weeklyTarget: null,
    hasProgression: false,
    currentLevel: null,
    maxLevel: null,
    shouldSuggestAdvance: false,
    totalRepetitions: 10,
    totalValue: null,
    avgDailyValue: null,
    currentStreak: 0,
    longestStreak: 0,
    completionRateWeekly: 80,
    avgGapDays: null,
    lastCompletedAt: null,
    retomaCount: 0,
    milestone: null,
    completionsByDate: {},
    ...overrides,
  };
}

describe('HabitCard', () => {
  it('renders the name and a toggle that calls onToggle', async () => {
    const onToggle = vi.fn();
    render(<HabitCard {...baseProps} onToggle={onToggle} />);
    expect(screen.getByText('Leer')).toBeDefined();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Completar hábito' }));
    expect(onToggle).toHaveBeenCalled();
  });

  it('shows sober text stats instead of flames or badges', () => {
    render(
      <HabitCard
        {...baseProps}
        stat={makeStat({ currentStreak: 12, hasProgression: true, currentLevel: 2, maxLevel: 5, milestone: '21_reps' })}
      />,
    );
    expect(screen.getByText(/Racha: 12 días/)).toBeDefined();
    expect(screen.getByText(/Nivel 2\/5/)).toBeDefined();
    expect(screen.getByText(/21 repeticiones/)).toBeDefined();
  });

  it('uses singular for a one day streak', () => {
    render(<HabitCard {...baseProps} stat={makeStat({ currentStreak: 1 })} />);
    expect(screen.getByText(/Racha: 1 día(?!s)/)).toBeDefined();
  });

  it('shows weekly count progress', () => {
    render(
      <HabitCard
        {...baseProps}
        habit={{ ...habit, frequency_mode: 'weekly_count', weekly_target: 3 }}
        weekCompletionCount={2}
      />,
    );
    expect(screen.getByText(/2\/3 sem/)).toBeDefined();
  });

  it('renders quantity controls with ink-only progress and no inline colour', () => {
    const onIncrement = vi.fn();
    const { container } = render(
      <HabitCard
        {...baseProps}
        habit={{ ...habit, tracking_type: 'quantity', target_value: 8, unit: 'vasos' }}
        currentValue={4}
        onIncrement={onIncrement}
      />,
    );
    expect(screen.getByText('4/8 vasos')).toBeDefined();
    const fill = container.querySelector('[style*="width"]') as HTMLElement;
    expect(fill.style.width).toBe('50%');
    expect(fill.style.backgroundColor).toBe('');
    expect(fill.className).toContain('bg-ink');
  });

  it('increments and decrements quantity', async () => {
    const onIncrement = vi.fn();
    const user = userEvent.setup();
    render(
      <HabitCard
        {...baseProps}
        habit={{ ...habit, tracking_type: 'quantity', target_value: 8, unit: 'vasos' }}
        currentValue={4}
        onIncrement={onIncrement}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Incrementar' }));
    await user.click(screen.getByRole('button', { name: 'Decrementar' }));
    expect(onIncrement).toHaveBeenNthCalledWith(1, 1);
    expect(onIncrement).toHaveBeenNthCalledWith(2, -1);
  });

  it('starts and stops the timer', async () => {
    const onTimerStart = vi.fn();
    const onTimerStop = vi.fn();
    const user = userEvent.setup();
    const timerHabit = { ...habit, tracking_type: 'timer' as const, target_value: 30, unit: 'min' };
    const { rerender } = render(
      <HabitCard {...baseProps} habit={timerHabit} onTimerStart={onTimerStart} onTimerStop={onTimerStop} />,
    );
    await user.click(screen.getByRole('button', { name: 'Iniciar temporizador' }));
    expect(onTimerStart).toHaveBeenCalled();

    rerender(
      <HabitCard
        {...baseProps}
        habit={timerHabit}
        isTimerRunning
        elapsedSeconds={65}
        onTimerStart={onTimerStart}
        onTimerStop={onTimerStop}
      />,
    );
    expect(screen.getByText('01:05')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Detener temporizador' }));
    expect(onTimerStop).toHaveBeenCalled();
  });

  it('opens edit when the name is pressed', async () => {
    const onEdit = vi.fn();
    render(<HabitCard {...baseProps} onEdit={onEdit} />);
    await userEvent.setup().click(screen.getByText('Leer'));
    expect(onEdit).toHaveBeenCalled();
  });
});
