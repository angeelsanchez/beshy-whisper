import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';
import { readOnboardingState, saveOnboardingState, toLocalDateKey } from '@/lib/onboarding';

const { mockUseSession } = vi.hoisted(() => ({ mockUseSession: vi.fn() }));
vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));

import OnboardingHint from '../OnboardingHint';
import { useOnboardingHint } from '../useOnboardingHint';

const USER_ID = 'user-1';
const NOW = new Date('2026-10-21T12:00:00');
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function completedAgo(ms: number, choice: 'write' | 'frog' | null = 'write'): void {
  saveOnboardingState(USER_ID, { completedAt: new Date(NOW.getTime() - ms).toISOString(), choice });
}

describe('useOnboardingHint / OnboardingHint', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    window.localStorage.clear();
    mockUseSession.mockReturnValue({ data: { user: { id: USER_ID } }, status: 'authenticated' });
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('suggests a pillar not chosen on the first day', () => {
    completedAgo(HOUR_MS);
    render(<OnboardingHint />);
    expect(screen.getByText('Siguiente paso:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Elige tu sapo de hoy: la tarea que más evitas.' })).toHaveAttribute('href', '/sapo');
  });

  it('suggests the next pillar on day two', () => {
    completedAgo(DAY_MS + HOUR_MS);
    render(<OnboardingHint />);
    expect(screen.getByRole('link', { name: 'Prueba una sesión de foco corta.' })).toHaveAttribute('href', '/focus');
  });

  it('disappears after three days', () => {
    completedAgo(3 * DAY_MS + HOUR_MS);
    const { container } = render(<OnboardingHint />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing without onboarding state or without session', () => {
    const { container, rerender } = render(<OnboardingHint />);
    expect(container).toBeEmptyDOMElement();
    completedAgo(HOUR_MS);
    mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated' });
    rerender(<OnboardingHint />);
    expect(container).toBeEmptyDOMElement();
  });

  it('hides for the rest of the day when dismissed', () => {
    completedAgo(HOUR_MS);
    const { container } = render(<OnboardingHint className="mb-4" />);
    expect(container.firstChild).toHaveClass('mb-4');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar el siguiente paso por hoy' }));
    expect(container).toBeEmptyDOMElement();
    expect(readOnboardingState(USER_ID)?.hintDismissedOn).toBe(toLocalDateKey(NOW));
  });

  it('dismiss is a no-op without state', () => {
    const { result } = renderHook(() => useOnboardingHint());
    act(() => result.current.dismiss());
    expect(result.current.hint).toBeNull();
    expect(readOnboardingState(USER_ID)).toBeNull();
  });
});
