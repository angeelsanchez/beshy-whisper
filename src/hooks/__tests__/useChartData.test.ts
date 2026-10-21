import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockFetchOwnEntries, mockLogger } = vi.hoisted(() => ({
  mockFetchOwnEntries: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/own-entries-client', () => ({ fetchOwnEntries: mockFetchOwnEntries }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => { throw new Error('anon reads of own entries are forbidden'); } } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useMoodDistribution, useObjectivesRate, usePostingFrequency } from '../useChartData';

const NOW = new Date(2026, 9, 21, 12);
const WINDOW = '2026-09-22';

function daysAgo(n: number): string {
  return new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - n, 12).toISOString();
}

describe('useChartData (own stats through the API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not fetch without a user', async () => {
    const { result } = renderHook(() => usePostingFrequency(null));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
    expect(result.current.data.every(w => w.count === 0)).toBe(true);
  });

  it('counts private whispers per week over 12 weeks and exposes the plan window', async () => {
    mockFetchOwnEntries.mockResolvedValue({
      entries: [
        { id: 'a', fecha: daysAgo(0), franja: 'DIA', mood: null, objectives: [] },
        { id: 'b', fecha: daysAgo(0), franja: 'NOCHE', mood: null, objectives: [] },
      ],
      windowStart: WINDOW,
    });
    const { result } = renderHook(() => usePostingFrequency('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const [request] = mockFetchOwnEntries.mock.calls[0] as [{ fields: string; from: Date }];
    expect(request.fields).toBe('activity');
    expect(request.from).toBeInstanceOf(Date);
    expect(result.current.data).toHaveLength(12);
    expect(result.current.data[11].count).toBe(2);
    expect(result.current.windowStart).toBe(WINDOW);
  });

  it('weeks run Monday to Sunday: last Sunday belongs to the previous week', async () => {
    // NOW is Wednesday 21 Oct 2026: Monday 19 opens the current week, Sunday 18 closes the previous one.
    mockFetchOwnEntries.mockResolvedValue({
      entries: [
        { id: 'mon', fecha: daysAgo(2), franja: 'DIA', mood: null, objectives: [] },
        { id: 'sun', fecha: daysAgo(3), franja: 'DIA', mood: null, objectives: [] },
      ],
      windowStart: WINDOW,
    });
    const { result } = renderHook(() => usePostingFrequency('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data[11]).toMatchObject({ count: 1 });
    expect(result.current.data[11].week).toMatch(/^19 /);
    expect(result.current.data[10]).toMatchObject({ count: 1 });
    expect(result.current.data[10].week).toMatch(/^12 /);
    const [request] = mockFetchOwnEntries.mock.calls[0] as [{ from: Date }];
    expect(request.from.getDay()).toBe(1);
  });

  it('distributes moods without a client-side start date (the server clips it)', async () => {
    const { MOOD_VALUES } = await import('@/types/mood');
    const valid = MOOD_VALUES[0];
    mockFetchOwnEntries.mockResolvedValue({
      entries: [
        { id: 'a', fecha: daysAgo(1), franja: 'DIA', mood: valid, objectives: [] },
        { id: 'b', fecha: daysAgo(2), franja: 'DIA', mood: valid, objectives: [] },
        { id: 'c', fecha: daysAgo(3), franja: 'DIA', mood: 'not-a-mood', objectives: [] },
        { id: 'd', fecha: daysAgo(4), franja: 'DIA', mood: null, objectives: [] },
      ],
      windowStart: null,
    });
    const { result } = renderHook(() => useMoodDistribution('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(mockFetchOwnEntries).toHaveBeenCalledWith({ fields: 'activity', from: undefined });
    expect(result.current.data).toEqual([{ mood: valid, count: 2 }]);
  });

  it('computes the objectives rate from objectives of private day whispers', async () => {
    mockFetchOwnEntries.mockResolvedValue({
      entries: [
        {
          id: 'a', fecha: daysAgo(0), franja: 'DIA', mood: null,
          objectives: [
            { id: 'o1', entry_id: 'a', done: true, created_at: daysAgo(0) },
            { id: 'o2', entry_id: 'a', done: false, created_at: daysAgo(0) },
          ],
        },
      ],
      windowStart: null,
    });
    const { result } = renderHook(() => useObjectivesRate('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data[11].rate).toBe(50);
    expect(result.current.data[0].rate).toBe(0);
  });

  it('falls back to empty data and logs when the API fails', async () => {
    mockFetchOwnEntries.mockRejectedValueOnce(new Error('boom')).mockRejectedValueOnce('offline');
    const first = renderHook(() => useObjectivesRate('user-1'));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    const second = renderHook(() => useMoodDistribution('user-1'));
    await waitFor(() => expect(second.result.current.loading).toBe(false));

    expect(first.result.current.data.every(w => w.rate === 0)).toBe(true);
    expect(second.result.current.data).toEqual([]);
    expect(mockLogger.warn).toHaveBeenCalledWith('Error fetching own activity for charts', { detail: 'boom' });
    expect(mockLogger.warn).toHaveBeenCalledWith('Error fetching own activity for charts', { detail: 'offline' });
  });

  it('ignores responses that arrive after unmount', async () => {
    let resolveLate: (value: unknown) => void = () => undefined;
    let rejectLate: (reason: unknown) => void = () => undefined;
    mockFetchOwnEntries
      .mockImplementationOnce(() => new Promise(resolve => { resolveLate = resolve; }))
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectLate = reject; }));
    const ok = renderHook(() => usePostingFrequency('user-1'));
    const ko = renderHook(() => useMoodDistribution('user-1'));
    ok.unmount();
    ko.unmount();
    resolveLate({ entries: [], windowStart: null });
    rejectLate(new Error('late'));
    await Promise.resolve();
    await Promise.resolve();
    expect(ok.result.current.loading).toBe(true);
    expect(ko.result.current.loading).toBe(true);
  });
});
