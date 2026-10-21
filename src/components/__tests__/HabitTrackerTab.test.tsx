import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ isDay: true }),
}));

vi.mock('@/utils/habit-helpers', () => ({
  getWeekCompletionCount: vi.fn(() => 3),
}));

const limitState = vi.hoisted(() => ({ status: null as { active: number; max: number | null } | null }));
vi.mock('@/hooks/useHabitLimit', () => ({
  useHabitLimit: () => ({ status: limitState.status, loading: false, refresh: vi.fn() }),
}));

import HabitTrackerTab from '../HabitTrackerTab';
import type { Habit } from '@/hooks/useHabits';

const today = '2026-02-20';

const baseHabit: Habit = {
  id: 'h-base',
  user_id: 'u1',
  name: 'Base',
  description: null,
  frequency: 'daily',
  frequency_mode: 'specific_days',
  target_days_per_week: 7,
  target_days: [0, 1, 2, 3, 4, 5, 6],
  weekly_target: null,
  color: '#4A2E1B',
  tracking_type: 'binary',
  target_value: null,
  unit: null,
  icon: null,
  category: null,
  reminder_time: null,
  has_progression: false,
  current_level: null,
  level_started_at: null,
  is_shareable: false,
  is_active: true,
  sort_order: 0,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
};

const dailyHabit: Habit = { ...baseHabit, id: 'h-daily', name: 'Meditar' };

const weeklyHabit: Habit = {
  ...baseHabit,
  id: 'h-weekly',
  name: 'Correr',
  frequency: 'weekly',
  frequency_mode: 'weekly_count',
  target_days: [],
  weekly_target: 3,
  color: '#8B5A2B',
};

const mockOnToggle = vi.fn();
const mockOnIncrement = vi.fn();

const defaultProps = {
  habits: [dailyHabit, weeklyHabit],
  stats: [],
  isCompleted: vi.fn(() => false),
  getValue: vi.fn(() => 0),
  toggling: false,
  today,
  activeTimerHabitId: null,
  elapsedSeconds: 0,
  completedMap: new Map<string, Set<string>>(),
  onToggle: mockOnToggle,
  onIncrement: mockOnIncrement,
  onTimerStart: vi.fn(),
  onTimerStop: vi.fn(),
  onEdit: vi.fn(),
  onAdd: vi.fn(),
};

describe('HabitTrackerTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders daily and weekly habit sections', () => {
    render(<HabitTrackerTab {...defaultProps} />);
    expect(screen.getByText('Hábitos diarios')).toBeDefined();
    expect(screen.getByText('Hábitos semanales')).toBeDefined();
  });

  it('renders the add habit button', () => {
    render(<HabitTrackerTab {...defaultProps} />);
    expect(screen.getByText('Nuevo hábito')).toBeDefined();
  });

  it('calls onAdd when add button is clicked', async () => {
    const user = userEvent.setup();
    render(<HabitTrackerTab {...defaultProps} />);

    await user.click(screen.getByText('Nuevo hábito'));
    expect(defaultProps.onAdd).toHaveBeenCalled();
  });

  it('passes today as displayDate to onToggle by default', async () => {
    const user = userEvent.setup();
    render(<HabitTrackerTab {...defaultProps} />);

    const [toggleButton] = screen.getAllByRole('button', { name: 'Completar hábito' });
    await user.click(toggleButton);
    expect(mockOnToggle).toHaveBeenCalledWith('h-daily', today);
  });

  it('navigates to previous day on chevron click', async () => {
    const user = userEvent.setup();
    render(<HabitTrackerTab {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Día anterior' }));

    expect(screen.getByText(/19/)).toBeDefined();
  });

  it('shows empty state when no habits', () => {
    render(<HabitTrackerTab {...defaultProps} habits={[]} />);
    expect(screen.getByText('Nuevo hábito')).toBeDefined();
    expect(screen.getByText('Aún no tienes hábitos.')).toBeDefined();
  });

  it('disables the next-day button while viewing today', () => {
    render(<HabitTrackerTab {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'Día siguiente' })).toHaveProperty('disabled', true);
  });

  it('exposes completion state through aria-pressed', () => {
    const isCompleted = vi.fn((habitId: string) => habitId === 'h-daily');
    render(<HabitTrackerTab {...defaultProps} isCompleted={isCompleted} />);

    expect(screen.getByRole('button', { name: 'Desmarcar hábito' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Completar hábito' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('renders no per-habit colour and no dashed borders', () => {
    const { container } = render(<HabitTrackerTab {...defaultProps} />);
    expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{6}|rgb\(\s*\d/);
    expect(container.innerHTML).not.toContain('dashed');
    expect(container.querySelector('[style*="background"]')).toBeNull();
  });

  describe('plan quota on "Nuevo hábito"', () => {
    beforeEach(() => {
      limitState.status = null;
    });

    it('opens the wizard while there is room', async () => {
      limitState.status = { active: 2, max: 3 };
      const onAdd = vi.fn();
      render(<HabitTrackerTab {...defaultProps} onAdd={onAdd} />);
      await userEvent.setup().click(screen.getByRole('button', { name: 'Nuevo hábito' }));
      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('says the quota is full before the wizard, with the real number', async () => {
      limitState.status = { active: 2, max: 3 };
      const onAdd = vi.fn();
      const user = userEvent.setup();
      // The live list (3 habits) wins over a stale server count (2).
      render(<HabitTrackerTab {...defaultProps} habits={[dailyHabit, weeklyHabit, { ...dailyHabit, id: 'h-3' }]} onAdd={onAdd} />);
      await user.click(screen.getByRole('button', { name: 'Nuevo hábito' }));

      expect(onAdd).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog', { name: 'Has llegado a 3 hábitos activos' })).toBeDefined();
      expect(screen.getByText('Tu plan permite 3 hábitos activos. Archiva uno o mejora tu plan para crear otro.')).toBeDefined();

      await user.click(screen.getByRole('button', { name: 'Ahora no' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('lets the server decide when the quota could not be checked or is unlimited', async () => {
      const onAdd = vi.fn();
      const user = userEvent.setup();
      const { unmount } = render(<HabitTrackerTab {...defaultProps} onAdd={onAdd} />);
      await user.click(screen.getByRole('button', { name: 'Nuevo hábito' }));
      unmount();

      limitState.status = { active: 40, max: null };
      render(<HabitTrackerTab {...defaultProps} onAdd={onAdd} />);
      await user.click(screen.getByRole('button', { name: 'Nuevo hábito' }));
      expect(onAdd).toHaveBeenCalledTimes(2);
    });
  });
});
