import { describe, it, expect } from 'vitest';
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
});
