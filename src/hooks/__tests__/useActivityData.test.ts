import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockFetchOwnEntries, mockLogger } = vi.hoisted(() => ({
  mockFetchOwnEntries: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/own-entries-client', () => ({ fetchOwnEntries: mockFetchOwnEntries }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => { throw new Error('anon reads of own entries are forbidden'); } } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useActivityData } from '../useActivityData';

function localNoonDaysAgo(n: number): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12).toISOString();
}

describe('useActivityData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns an empty, non-loading state without a user', async () => {
    const { result } = renderHook(() => useActivityData(null));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.streak).toBe(0);
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });

  it('reads the last year of own entries (dates preset, unwindowed) through the API', async () => {
    mockFetchOwnEntries.mockResolvedValueOnce({ entries: [], windowStart: null });
    const { result } = renderHook(() => useActivityData('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const [request] = mockFetchOwnEntries.mock.calls[0] as [{ fields: string; from: Date }];
    expect(request.fields).toBe('dates');
    const daysBack = (Date.now() - request.from.getTime()) / (24 * 60 * 60 * 1000);
    expect(daysBack).toBeGreaterThanOrEqual(364);
    expect(daysBack).toBeLessThanOrEqual(367);
  });

  it('counts private whispers in the streak and calendar', async () => {
    mockFetchOwnEntries.mockResolvedValueOnce({
      entries: [
        { id: 'a', fecha: localNoonDaysAgo(0), franja: 'NOCHE' },
        { id: 'b', fecha: localNoonDaysAgo(0), franja: 'DIA' },
        { id: 'c', fecha: localNoonDaysAgo(2), franja: 'NOCHE' },
        { id: 'd', fecha: localNoonDaysAgo(3), franja: 'DIA' },
      ],
      windowStart: null,
    });
    const { result } = renderHook(() => useActivityData('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.totalPosts).toBe(4);
    expect(result.current.streak).toBeGreaterThanOrEqual(2);
    expect(result.current.streakStatus).toBe('active');
    const today = result.current.days[result.current.days.length - 1];
    expect(today).toMatchObject({ count: 2, hasDayPost: true, hasNightPost: true });
  });

  it('stops loading and logs when the API fails', async () => {
    mockFetchOwnEntries.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useActivityData('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockLogger.error).toHaveBeenCalledWith('Unexpected error fetching activity data', expect.any(Object));
  });
});
