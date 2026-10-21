import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { mockLogger } = vi.hoisted(() => ({ mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useHabitLimit } from '../useHabitLimit';

const mockFetch = vi.fn();

const json = (body: unknown, ok = true): Response => ({ ok, json: () => Promise.resolve(body) }) as unknown as Response;

describe('useHabitLimit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the quota without caching', async () => {
    mockFetch.mockResolvedValue(json({ active: 3, max: 3 }));
    const { result } = renderHook(() => useHabitLimit());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.status).toEqual({ active: 3, max: 3 });
    expect(mockFetch).toHaveBeenCalledWith('/api/habits/limit', { cache: 'no-store' });
  });

  it('refreshes when the habit list changes', async () => {
    mockFetch.mockResolvedValueOnce(json({ active: 2, max: 3 })).mockResolvedValueOnce(json({ active: 3, max: 3 }));
    const { result } = renderHook(() => useHabitLimit());
    await waitFor(() => expect(result.current.status?.active).toBe(2));
    act(() => {
      window.dispatchEvent(new Event('habits-changed'));
    });
    await waitFor(() => expect(result.current.status?.active).toBe(3));
  });

  it('gives no status when the API fails or answers garbage, so the server decides', async () => {
    mockFetch.mockResolvedValueOnce(json({ error: 'x' }, false));
    const { result } = renderHook(() => useHabitLimit());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.status).toBeNull();

    mockFetch.mockResolvedValueOnce(json({ active: 'three' }));
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.status).toBeNull();

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.status).toBeNull();
    expect(mockLogger.warn).toHaveBeenCalled();

    mockFetch.mockRejectedValueOnce('offline');
    await act(async () => {
      await result.current.refresh();
    });
    expect(mockLogger.warn).toHaveBeenCalledTimes(2);
  });

  it('does not fetch while disabled and is not loading', () => {
    const { result } = renderHook(() => useHabitLimit(false));
    expect(result.current.loading).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('is loading as soon as it gets enabled (no gap before the first answer)', async () => {
    mockFetch.mockResolvedValue(json({ active: 0, max: 3 }));
    const { result, rerender } = renderHook(({ enabled }: { enabled: boolean }) => useHabitLimit(enabled), {
      initialProps: { enabled: false },
    });
    rerender({ enabled: true });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
  });
});
