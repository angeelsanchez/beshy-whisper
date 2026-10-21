import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import type { OnboardingResult } from '@/components/onboarding/OnboardingSheet';
import { GUIDED_MODE_STORAGE_KEY } from '@/lib/guided-entry';
import { onboardingStorageKey, readOnboardingState, saveOnboardingState } from '@/lib/onboarding';

const { mockUseSession, mockUsePathname, mockPush, mockFetch, mockWarn } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockUsePathname: vi.fn(),
  mockPush: vi.fn(),
  mockFetch: vi.fn(),
  mockWarn: vi.fn(),
}));

vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));
vi.mock('next/navigation', () => ({
  usePathname: mockUsePathname,
  useRouter: () => ({ push: mockPush }),
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: mockWarn, error: vi.fn(), info: vi.fn() } }));

const RESULTS: Readonly<Record<string, OnboardingResult>> = {
  skip: { choice: null, goToPillar: false },
  write: { choice: 'write', goToPillar: true },
  frog: { choice: 'frog', goToPillar: true },
  keepFocus: { choice: 'focus', goToPillar: false },
};

vi.mock('@/components/onboarding/OnboardingSheet', () => ({
  default: ({ onFinish }: { onFinish: (result: OnboardingResult) => void }) => (
    <div role="dialog" aria-label="Onboarding">
      {Object.entries(RESULTS).map(([name, result]) => (
        <button key={name} type="button" onClick={() => onFinish(result)}>
          {name}
        </button>
      ))}
    </div>
  ),
}));

import OnboardingGate from '../OnboardingGate';

const USER_ID = 'user-1';

function jsonResponse(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
}

function serverSays(needsOnboarding: boolean | null) {
  mockFetch.mockImplementation((_url: string, init?: { method?: string }) =>
    init?.method === 'POST' ? jsonResponse({ persisted: true }) : jsonResponse({ needsOnboarding }),
  );
}

function postCalls(): unknown[][] {
  return mockFetch.mock.calls.filter((args: unknown[]) => (args[1] as { method?: string } | undefined)?.method === 'POST');
}

describe('OnboardingGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    globalThis.fetch = mockFetch;
    mockUseSession.mockReturnValue({ data: { user: { id: USER_ID } }, status: 'authenticated' });
    mockUsePathname.mockReturnValue('/feed');
    serverSays(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('shows the sheet for a new account once the name step is settled', async () => {
    render(<OnboardingGate ready />);
    expect(await screen.findByRole('dialog', { name: 'Onboarding' })).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledWith('/api/user/onboarding');
  });

  it('waits for the name step', async () => {
    const { rerender } = render(<OnboardingGate ready={false} />);
    await act(async () => {});
    expect(mockFetch).not.toHaveBeenCalled();
    rerender(<OnboardingGate ready />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('waits for the delay after the name step before checking', async () => {
    vi.useFakeTimers();
    render(<OnboardingGate ready delayMs={1500} />);
    await act(async () => {
      vi.advanceTimersByTime(1499);
    });
    expect(mockFetch).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('does nothing without an authenticated session', async () => {
    mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated' });
    render(<OnboardingGate ready />);
    await act(async () => {});
    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays away from excluded routes', async () => {
    mockUsePathname.mockReturnValue('/login');
    render(<OnboardingGate ready />);
    await act(async () => {});
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('is shown only once: a completed device never asks the server again', async () => {
    saveOnboardingState(USER_ID, { completedAt: new Date().toISOString(), choice: null });
    render(<OnboardingGate ready />);
    await act(async () => {});
    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show when the server says the account is already onboarded', async () => {
    serverSays(false);
    render(<OnboardingGate ready />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('falls back to the device when the server cannot tell', async () => {
    serverSays(null);
    render(<OnboardingGate ready />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('does not show when the status request fails', async () => {
    mockFetch.mockImplementation(() => jsonResponse({ error: 'x' }, false));
    render(<OnboardingGate ready />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show on a network error', async () => {
    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')));
    render(<OnboardingGate ready />);
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Error fetching onboarding status', expect.any(Object)));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('skipping closes the sheet, remembers it on the device and on the server', async () => {
    render(<OnboardingGate ready />);
    fireEvent.click(await screen.findByRole('button', { name: 'skip' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(readOnboardingState(USER_ID)).toEqual(expect.objectContaining({ choice: null }));
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(JSON.parse((postCalls()[0][1] as { body: string }).body)).toEqual({ choice: null });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('routes "write" to /create with the guided mode on', async () => {
    render(<OnboardingGate ready />);
    fireEvent.click(await screen.findByRole('button', { name: 'write' }));
    expect(mockPush).toHaveBeenCalledWith('/create');
    expect(window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY)).toBe('on');
  });

  it('routes other pillars without touching the guided mode', async () => {
    render(<OnboardingGate ready />);
    fireEvent.click(await screen.findByRole('button', { name: 'frog' }));
    expect(mockPush).toHaveBeenCalledWith('/sapo');
    expect(window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY)).toBeNull();
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(JSON.parse((postCalls()[0][1] as { body: string }).body)).toEqual({ choice: 'frog' });
  });

  it('records the choice without navigating when asked not to go there yet', async () => {
    render(<OnboardingGate ready />);
    fireEvent.click(await screen.findByRole('button', { name: 'keepFocus' }));
    expect(mockPush).not.toHaveBeenCalled();
    expect(readOnboardingState(USER_ID)?.choice).toBe('focus');
  });

  it('keeps the local completion when the server save fails', async () => {
    render(<OnboardingGate ready />);
    const skip = await screen.findByRole('button', { name: 'skip' });
    mockFetch.mockImplementation(() => jsonResponse({ error: 'x' }, false));
    fireEvent.click(skip);
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Onboarding completion not saved', { status: 500 }));
    expect(window.localStorage.getItem(onboardingStorageKey(USER_ID))).not.toBeNull();
  });

  it('logs a network error while saving', async () => {
    render(<OnboardingGate ready />);
    const skip = await screen.findByRole('button', { name: 'skip' });
    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')));
    fireEvent.click(skip);
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Error saving onboarding completion', expect.any(Object)));
  });

  it('checks only once per user even if the route changes', async () => {
    serverSays(false);
    const { rerender } = render(<OnboardingGate ready />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockUsePathname.mockReturnValue('/habits');
    rerender(<OnboardingGate ready />);
    await act(async () => {});
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('ignores a finish after the session ended', async () => {
    const { rerender } = render(<OnboardingGate ready />);
    const skip = await screen.findByRole('button', { name: 'skip' });
    mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated' });
    rerender(<OnboardingGate ready />);
    fireEvent.click(skip);
    expect(postCalls()).toHaveLength(0);
  });
});
