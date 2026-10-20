import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { mockFetchOwnEntries, mockLogger, sessionValue } = vi.hoisted(() => ({
  mockFetchOwnEntries: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  sessionValue: { session: { user: { id: 'user-1' } } as { user: { id: string } } | null },
}));

vi.mock('@/lib/own-entries-client', () => ({ fetchOwnEntries: mockFetchOwnEntries }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => { throw new Error('anon reads of own entries are forbidden'); } } }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => sessionValue }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useDailyPostStatus } from '../useDailyPostStatus';

const DAY_TIME = new Date(2026, 9, 21, 10, 0, 0);
const NIGHT_TIME = new Date(2026, 9, 21, 22, 0, 0);

describe('useDailyPostStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionValue.session = { user: { id: 'user-1' } };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks the API for today\'s own entries (private included) with local day bounds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(DAY_TIME);
    mockFetchOwnEntries.mockResolvedValue({ entries: [{ id: 'p', fecha: DAY_TIME.toISOString(), franja: 'DIA' }], windowStart: null });

    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(mockFetchOwnEntries).toHaveBeenCalledWith({
      fields: 'dates',
      from: new Date(2026, 9, 21),
      to: new Date(2026, 9, 22),
    });
    expect(result.current).toMatchObject({ hasDayPost: true, hasNightPost: false, missingCount: 1, contextualMissingCount: 0 });
  });

  it('counts both missing slots at night', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NIGHT_TIME);
    mockFetchOwnEntries.mockResolvedValue({ entries: [], windowStart: null });

    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ missingCount: 2, contextualMissingCount: 2 });
  });

  it('marks a private night whisper as done', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NIGHT_TIME);
    mockFetchOwnEntries.mockResolvedValue({
      entries: [
        { id: 'd', fecha: DAY_TIME.toISOString(), franja: 'DIA' },
        { id: 'n', fecha: NIGHT_TIME.toISOString(), franja: 'NOCHE' },
      ],
      windowStart: null,
    });
    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ hasDayPost: true, hasNightPost: true, missingCount: 0, contextualMissingCount: 0 });
  });

  it('stops loading without querying when there is no session', async () => {
    sessionValue.session = null;
    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });

  it('logs and stops loading when the API fails', async () => {
    mockFetchOwnEntries.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockLogger.error).toHaveBeenCalledWith('Error checking daily posts', expect.any(Object));
    expect(result.current.hasDayPost).toBe(false);
  });

  it('re-checks periodically and stops on unmount', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    mockFetchOwnEntries.mockResolvedValue({ entries: [], windowStart: null });
    const { result, unmount } = renderHook(() => useDailyPostStatus());
    await act(async () => { await Promise.resolve(); });
    expect(result.current.loading).toBe(false);
    expect(mockFetchOwnEntries).toHaveBeenCalledTimes(1);

    await act(async () => { vi.advanceTimersByTime(5 * 60 * 1000); });
    expect(mockFetchOwnEntries).toHaveBeenCalledTimes(2);

    unmount();
    await act(async () => { vi.advanceTimersByTime(5 * 60 * 1000); });
    expect(mockFetchOwnEntries).toHaveBeenCalledTimes(2);
  });
});
