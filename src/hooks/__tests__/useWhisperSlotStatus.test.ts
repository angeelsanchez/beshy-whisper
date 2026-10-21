import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { mockFetchOwnEntries, mockLogger } = vi.hoisted(() => ({
  mockFetchOwnEntries: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/own-entries-client', () => ({ fetchOwnEntries: mockFetchOwnEntries }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useWhisperSlotStatus } from '../useWhisperSlotStatus';

// Wednesday 21 Oct 2026, 10:00 local: the week runs Monday 19 → Monday 26.
const NOW = new Date(2026, 9, 21, 10, 0, 0);

function respond({ today = [], week = [] }: { today?: readonly { franja: string }[]; week?: readonly { franja: string }[] }): void {
  mockFetchOwnEntries.mockImplementation((request: { franja?: string }) =>
    Promise.resolve({ entries: request.franja === 'SEMANA' ? week : today, windowStart: null }),
  );
}

describe('useWhisperSlotStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads today and this week (Monday to Monday) through the API', async () => {
    respond({ today: [{ franja: 'DIA' }], week: [{ franja: 'SEMANA' }] });
    const { result } = renderHook(() => useWhisperSlotStatus({ enabled: true, franja: 'DIA' }));
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.done).toEqual({ DIA: true, NOCHE: false, SEMANA: true });
    expect(mockFetchOwnEntries).toHaveBeenCalledWith(expect.objectContaining({
      fields: 'dates',
      from: new Date(2026, 9, 21),
      to: new Date(2026, 9, 22),
    }));
    expect(mockFetchOwnEntries).toHaveBeenCalledWith(expect.objectContaining({
      fields: 'dates',
      franja: 'SEMANA',
      from: new Date(2026, 9, 19),
      to: new Date(2026, 9, 26),
      limit: 1,
    }));
  });

  it('does nothing when disabled (guests)', () => {
    const { result } = renderHook(() => useWhisperSlotStatus({ enabled: false, franja: 'DIA' }));
    expect(result.current.loading).toBe(false);
    expect(result.current.done).toEqual({ DIA: false, NOCHE: false, SEMANA: false });
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });

  it('marks nothing done when the check fails, so the server decides', async () => {
    mockFetchOwnEntries.mockRejectedValue(new Error('500'));
    const { result } = renderHook(() => useWhisperSlotStatus({ enabled: true, franja: 'DIA' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.done).toEqual({ DIA: false, NOCHE: false, SEMANA: false });
    expect(mockLogger.warn).toHaveBeenCalled();
    expect(mockLogger.error).not.toHaveBeenCalled();
  });

  it('stays silent about aborted checks', async () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    mockFetchOwnEntries.mockRejectedValue(abort);
    const { result } = renderHook(() => useWhisperSlotStatus({ enabled: true, franja: 'DIA' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.loading).toBe(true);
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });

  it('ignores a late answer after unmount', async () => {
    let resolveToday: (value: unknown) => void = () => undefined;
    mockFetchOwnEntries.mockImplementation((request: { franja?: string }) =>
      request.franja === 'SEMANA'
        ? Promise.resolve({ entries: [], windowStart: null })
        : new Promise((resolve) => { resolveToday = resolve; }),
    );
    const { unmount } = renderHook(() => useWhisperSlotStatus({ enabled: true, franja: 'DIA' }));
    unmount();
    await act(async () => {
      resolveToday({ entries: [{ franja: 'DIA' }], windowStart: null });
      await Promise.resolve();
    });
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });

  it('checks again when the franja changes and lets a publish close the slot', async () => {
    respond({});
    const { result, rerender } = renderHook(
      ({ franja }: { franja: 'DIA' | 'NOCHE' }) => useWhisperSlotStatus({ enabled: true, franja }),
      { initialProps: { franja: 'DIA' } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockFetchOwnEntries).toHaveBeenCalledTimes(2);

    act(() => result.current.markDone('DIA'));
    expect(result.current.done.DIA).toBe(true);

    rerender({ franja: 'NOCHE' });
    await waitFor(() => expect(mockFetchOwnEntries).toHaveBeenCalledTimes(4));
  });

  it('resets when it becomes disabled', async () => {
    respond({ today: [{ franja: 'DIA' }] });
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useWhisperSlotStatus({ enabled, franja: 'DIA' }),
      { initialProps: { enabled: true } },
    );
    await waitFor(() => expect(result.current.done.DIA).toBe(true));
    rerender({ enabled: false });
    expect(result.current.done.DIA).toBe(false);
  });
});
