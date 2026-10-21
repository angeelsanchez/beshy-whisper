import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import HabitCalendar from '../HabitCalendar';

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

describe('HabitCalendar', () => {
  it('shades days using ink opacity steps only', () => {
    const { container } = render(<HabitCalendar completionsByDate={{ [todayKey()]: 2 }} totalHabits={2} />);
    expect(container.innerHTML).toContain('bg-ink/80');
    expect(container.innerHTML).not.toMatch(/(green|red|amber|blue|accent|success|danger)/);
  });

  it('renders the weekday header and legend', () => {
    const { getByText } = render(<HabitCalendar completionsByDate={{}} totalHabits={0} />);
    expect(getByText('L')).toBeDefined();
    expect(getByText('Menos')).toBeDefined();
    expect(getByText('Más')).toBeDefined();
  });

  describe('week starts on Monday', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('orders the header L → D and pads the month to its first weekday', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // October 2026 starts on a Thursday: three empty cells (L, M, X) before day 1.
      vi.setSystemTime(new Date(2026, 9, 21, 12));
      const { container } = render(<HabitCalendar completionsByDate={{}} totalHabits={1} />);
      const cells = Array.from(container.querySelector('.grid')?.children ?? []);
      expect(cells.slice(0, 7).map((cell) => cell.textContent)).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
      expect(cells.slice(7, 10).every((cell) => cell.textContent === '')).toBe(true);
      expect(cells[10].textContent).toBe('1');
    });
  });
});
