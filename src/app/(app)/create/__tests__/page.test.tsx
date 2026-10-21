import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const state = vi.hoisted(() => ({
  posts: { hasDayPost: false, hasNightPost: false, contextualMissingCount: 1, loading: false },
}));

vi.mock('@/hooks/useAuthSession', () => ({
  useAuthSession: () => ({ session: { user: { id: 'u1' } }, status: 'authenticated' }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/useDailyPostStatus', () => ({ useDailyPostStatus: () => state.posts }));
vi.mock('@/components/WhisperForm', () => ({ default: () => <div data-testid="whisper-form" /> }));
vi.mock('@/components/DailyQuote', () => ({ default: () => null }));

import CreatePage from '../page';

function at(hour: number): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 21, hour));
}

describe('CreatePage reminder', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('nudges towards the slot that is still free', () => {
    at(10);
    state.posts = { hasDayPost: false, hasNightPost: false, contextualMissingCount: 1, loading: false };
    render(<CreatePage />);
    expect(screen.getByText(/Empieza con tu reflexión matutina/)).toBeInTheDocument();
    expect(screen.getByTestId('whisper-form')).toBeInTheDocument();
  });

  it('asks for the night whisper at night when only the day one exists', () => {
    at(22);
    state.posts = { hasDayPost: true, hasNightPost: false, contextualMissingCount: 1, loading: false };
    render(<CreatePage />);
    expect(screen.getByText(/Te falta tu whisper de noche/)).toBeInTheDocument();
  });

  it('asks for the day whisper while it is still missing', () => {
    at(11);
    state.posts = { hasDayPost: false, hasNightPost: true, contextualMissingCount: 1, loading: false };
    render(<CreatePage />);
    expect(screen.getByText(/Te falta tu whisper de día/)).toBeInTheDocument();
  });

  it('adds no second nudge once the current slot is written (the form shows the done state)', () => {
    at(22);
    state.posts = { hasDayPost: false, hasNightPost: true, contextualMissingCount: 1, loading: false };
    render(<CreatePage />);
    expect(screen.queryByText(/Ya tienes tu whisper/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Te falta/)).not.toBeInTheDocument();
  });
});
