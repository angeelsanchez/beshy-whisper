import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  useAuthSession: vi.fn(),
  useHabitStats: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('@/components/onboarding/OnboardingHint', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: mocks.replace }) }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mocks.useAuthSession }));
vi.mock('@/context/ThemeContext', () => ({ useTheme: () => ({ isDay: true }) }));
vi.mock('@/hooks/useHabits', () => ({ useHabits: () => ({ habits: [], loading: false }) }));
vi.mock('@/hooks/useHabitLogs', () => ({
  useHabitLogs: () => ({
    isCompleted: () => false,
    getValue: () => 0,
    toggleLog: vi.fn(),
    incrementLog: vi.fn(),
    toggling: false,
    completedMap: new Map(),
  }),
}));
vi.mock('@/hooks/useHabitStats', () => ({ useHabitStats: mocks.useHabitStats }));
vi.mock('@/hooks/useTimer', () => ({
  useTimer: () => ({ activeTimer: null, elapsedSeconds: 0, start: vi.fn(), stop: vi.fn(), cancel: vi.fn() }),
}));
vi.mock('@/hooks/useHabitLinks', () => ({ useHabitLinks: () => ({ activeLinks: [] }) }));
vi.mock('@/components/PartnerRequests', () => ({ default: () => null }));
vi.mock('@/components/CommunityTab', () => ({ default: () => <div>community-view</div> }));
vi.mock('@/components/HabitTrackerTab', () => ({ default: () => <div>tracker-view</div> }));
vi.mock('@/components/HabitProgressTab', () => ({ default: () => <div>progress-view</div> }));
vi.mock('@/components/focus/FocusView', () => ({ default: () => <div>focus-view</div> }));
vi.mock('@/components/frogs/FrogTodayCard', () => ({ default: () => <div>frog-card</div> }));
vi.mock('@/components/frogs/SapoView', () => ({ default: () => <div>sapo-view</div> }));
vi.mock('@/components/HabitChartsSimple', () => ({
  PlanWindowNote: ({ windowDays }: { windowDays: number | null }) => <p>window-note-{String(windowDays)}</p>,
}));

import HabitsPage from '../page';

function statsState(overrides: Record<string, unknown> = {}): void {
  mocks.useHabitStats.mockReturnValue({ stats: [], windowLimited: false, windowDays: null, refetch: vi.fn(), ...overrides });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useAuthSession.mockReturnValue({ session: { user: { id: 'u1' } }, isLoading: false });
  statsState();
});

describe('Hoy page (/habits)', () => {
  it('is titled Hoy and offers Hábitos · Sapo · Foco · Progreso · Grupos', () => {
    render(<HabitsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['Hábitos', 'Sapo', 'Foco', 'Progreso', 'Grupos']);
    expect(screen.getByRole('tablist', { name: 'Secciones de hoy' })).toBeInTheDocument();
  });

  it('starts on Hábitos with the frog card and tracker', () => {
    render(<HabitsPage />);
    expect(screen.getByRole('tab', { name: 'Hábitos' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('frog-card')).toBeInTheDocument();
    expect(screen.getByText('tracker-view')).toBeInTheDocument();
  });

  it.each([
    ['Sapo', 'sapo-view'],
    ['Foco', 'focus-view'],
    ['Progreso', 'progress-view'],
    ['Grupos', 'community-view'],
  ])('switches to %s', async (tab, content) => {
    render(<HabitsPage />);
    await userEvent.click(screen.getByRole('tab', { name: tab }));
    expect(screen.getByText(content)).toBeInTheDocument();
    expect(screen.queryByText('tracker-view')).not.toBeInTheDocument();
  });

  it('shows the plan window note in Progreso only when stats are limited', async () => {
    statsState({ windowLimited: true, windowDays: 30 });
    render(<HabitsPage />);
    await userEvent.click(screen.getByRole('tab', { name: 'Progreso' }));
    expect(screen.getByText('window-note-30')).toBeInTheDocument();
  });

  it('hides the note when the window is complete', async () => {
    render(<HabitsPage />);
    await userEvent.click(screen.getByRole('tab', { name: 'Progreso' }));
    expect(screen.queryByText(/window-note/)).not.toBeInTheDocument();
  });

  it('shows a loading line while auth loads and redirects without a session', () => {
    mocks.useAuthSession.mockReturnValue({ session: null, isLoading: true });
    const { unmount } = render(<HabitsPage />);
    expect(screen.getByText('Cargando...')).toBeInTheDocument();
    unmount();

    mocks.useAuthSession.mockReturnValue({ session: null, isLoading: false });
    render(<HabitsPage />);
    expect(mocks.replace).toHaveBeenCalledWith('/login');
  });
});
