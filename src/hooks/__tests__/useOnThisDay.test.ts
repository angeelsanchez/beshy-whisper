import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockFetchOwnEntries, mockLogger } = vi.hoisted(() => ({
  mockFetchOwnEntries: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/own-entries-client', () => ({ fetchOwnEntries: mockFetchOwnEntries }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => { throw new Error('anon reads of own entries are forbidden'); } } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useOnThisDay } from '../useOnThisDay';

const privateMemory = { id: 'e1', mensaje: 'Hace tiempo, en privado', fecha: '2026-09-21T10:00:00Z', franja: 'DIA', mood: 'calm' };
const empty = { entries: [], windowStart: null };

describe('useOnThisDay', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns no groups and does not query without a user', async () => {
    const { result } = renderHook(() => useOnThisDay(null));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.groups).toEqual([]);
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });

  it('asks the API for one local day per period with the memories preset', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 21, 12));
    mockFetchOwnEntries.mockResolvedValue(empty);

    const { result } = renderHook(() => useOnThisDay('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(mockFetchOwnEntries).toHaveBeenCalledTimes(5);
    expect(mockFetchOwnEntries).toHaveBeenCalledWith({
      fields: 'memories',
      from: new Date(2026, 8, 21),
      to: new Date(2026, 8, 22),
      limit: 10,
    });
    expect(mockFetchOwnEntries).toHaveBeenCalledWith(expect.objectContaining({
      from: new Date(2024, 9, 21),
      to: new Date(2024, 9, 22),
    }));
  });

  it('clamps to the last day of shorter months', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 31, 12));
    mockFetchOwnEntries.mockResolvedValue(empty);

    const { result } = renderHook(() => useOnThisDay('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockFetchOwnEntries).toHaveBeenCalledWith(expect.objectContaining({ from: new Date(2026, 1, 28) }));
  });

  it('includes private memories, keeps period order and skips failed or empty periods', async () => {
    mockFetchOwnEntries
      .mockResolvedValueOnce({ entries: [privateMemory], windowStart: null })
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce({ entries: [{ ...privateMemory, id: 'e12' }], windowStart: null })
      .mockResolvedValueOnce({ entries: [{ ...privateMemory, id: 'e24' }], windowStart: null });

    const { result } = renderHook(() => useOnThisDay('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.groups.map(g => g.label)).toEqual(['Hace 1 mes', 'Hace 1 año', 'Hace 2 años']);
    expect(result.current.groups[0].memories).toEqual([privateMemory]);
    expect(mockLogger.warn).toHaveBeenCalledWith('Error fetching On This Day memories', { detail: 'x' });
  });

  it('labels months under a year and logs non-Error failures', async () => {
    mockFetchOwnEntries
      .mockRejectedValueOnce('offline')
      .mockResolvedValueOnce({ entries: [privateMemory], windowStart: null })
      .mockResolvedValue({ entries: [{ ...privateMemory, id: 'e6' }], windowStart: null });

    const { result } = renderHook(() => useOnThisDay('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.groups.map(g => g.label)).toEqual(['Hace 3 meses', 'Hace 6 meses', 'Hace 1 año', 'Hace 2 años']);
    expect(mockLogger.warn).toHaveBeenCalledWith('Error fetching On This Day memories', { detail: 'offline' });
  });

  it('ignores results that arrive after unmount', async () => {
    let resolveFirst: (value: typeof empty) => void = () => undefined;
    mockFetchOwnEntries
      .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
      .mockResolvedValue(empty);
    const { result, unmount } = renderHook(() => useOnThisDay('user-1'));
    unmount();
    resolveFirst({ entries: [], windowStart: null });
    await Promise.resolve();
    expect(result.current.loading).toBe(true);
  });
});
