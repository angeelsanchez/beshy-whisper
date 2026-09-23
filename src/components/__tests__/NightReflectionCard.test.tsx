import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

const mockUseAuthSession = vi.fn();
const mockUseDailyPostStatus = vi.fn();

vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => mockUseAuthSession() }));
vi.mock('@/hooks/useDailyPostStatus', () => ({ useDailyPostStatus: () => mockUseDailyPostStatus() }));

import NightReflectionCard from '../NightReflectionCard';

function setTime(hour: number): void {
  vi.setSystemTime(new Date(2026, 8, 23, hour, 0, 0));
}

describe('NightReflectionCard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockUseAuthSession.mockReturnValue({ isAuthenticated: true });
    mockUseDailyPostStatus.mockReturnValue({ hasNightPost: false, loading: false });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the open reflection at night when the night whisper is missing', () => {
    setTime(21);
    render(<NightReflectionCard isDay={false} />);
    expect(screen.getByTestId('night-reflection-card')).toHaveAttribute('href', '/create');
    expect(screen.getByText('Tu reflexión de hoy sigue abierta')).toBeInTheDocument();
  });

  it('hides once the night whisper is written', () => {
    setTime(21);
    mockUseDailyPostStatus.mockReturnValue({ hasNightPost: true, loading: false });
    render(<NightReflectionCard isDay />);
    expect(screen.queryByTestId('night-reflection-card')).toBeNull();
  });

  it('hides during the day', () => {
    setTime(10);
    render(<NightReflectionCard isDay />);
    expect(screen.queryByTestId('night-reflection-card')).toBeNull();
  });

  it('hides for guests and while loading', () => {
    setTime(21);
    mockUseAuthSession.mockReturnValue({ isAuthenticated: false });
    const { rerender } = render(<NightReflectionCard isDay />);
    expect(screen.queryByTestId('night-reflection-card')).toBeNull();

    mockUseAuthSession.mockReturnValue({ isAuthenticated: true });
    mockUseDailyPostStatus.mockReturnValue({ hasNightPost: false, loading: true });
    rerender(<NightReflectionCard isDay />);
    expect(screen.queryByTestId('night-reflection-card')).toBeNull();
  });

  it('appears when the clock crosses into the night franja', () => {
    setTime(17);
    render(<NightReflectionCard isDay />);
    expect(screen.queryByTestId('night-reflection-card')).toBeNull();

    act(() => {
      setTime(18);
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId('night-reflection-card')).toBeInTheDocument();
  });
});
