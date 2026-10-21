import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mockUseActivityData = vi.fn();
vi.mock('@/hooks/useActivityData', () => ({ useActivityData: () => mockUseActivityData() }));

import ActivityCalendar from '../ActivityCalendar';

function setup(overrides: Record<string, unknown> = {}) {
  mockUseActivityData.mockReturnValue({
    days: [{ date: '2026-09-23', count: 1, hasDayPost: true, hasNightPost: false }],
    streak: 4,
    streakStatus: 'active',
    totalPosts: 10,
    loading: false,
    streakStartDate: '2026-09-20',
    ...overrides,
  });
}

describe('ActivityCalendar', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the streak count', () => {
    setup();
    render(<ActivityCalendar userId="u" />);
    expect(screen.getByText('Racha: 4 días')).toBeInTheDocument();
  });

  it('uses the singular for one day', () => {
    setup({ streak: 1 });
    render(<ActivityCalendar userId="u" />);
    expect(screen.getByText('Racha: 1 día')).toBeInTheDocument();
  });

  it('shows gentle guidance only on the own profile', () => {
    setup({ streakStatus: 'grace_used' });
    const { rerender } = render(<ActivityCalendar userId="u" />);
    expect(screen.queryByTestId('streak-guidance')).toBeNull();

    rerender(<ActivityCalendar userId="u" showStreakGuidance />);
    expect(screen.getByTestId('streak-guidance')).toHaveTextContent('día de descanso');
  });

  it('shows no guidance for an active streak', () => {
    setup();
    render(<ActivityCalendar userId="u" showStreakGuidance />);
    expect(screen.queryByTestId('streak-guidance')).toBeNull();
  });

  it('renders a loading skeleton', () => {
    setup({ loading: true });
    const { container } = render(<ActivityCalendar userId="u" />);
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
  });

  it('starts each week column on Monday (es-ES)', () => {
    setup();
    const { container } = render(<ActivityCalendar userId="u" />);
    const firstCell = container.querySelector('[title]');
    expect(firstCell?.getAttribute('title')).toMatch(/^lun/);
  });
});
