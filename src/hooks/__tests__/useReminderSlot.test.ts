import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useReminderSlot } from '../useReminderSlot';

const mockFetch = vi.fn();

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: () => Promise.resolve(body) } as Response;
}

describe('useReminderSlot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the stored slot', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ slot: 'morning' }));
    const { result } = renderHook(() => useReminderSlot());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.slot).toBe('morning');
  });

  it('falls back to the default slot on unexpected payloads', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(null));
    const { result } = renderHook(() => useReminderSlot());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.slot).toBe('night');
  });

  it('reports load errors', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}, false));
    const { result } = renderHook(() => useReminderSlot());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Error al cargar tu franja');
  });

  it('reports network errors on load but ignores aborts', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useReminderSlot());
    await waitFor(() => expect(result.current.error).toBe('Error al cargar tu franja'));

    const abort = new Error('aborted');
    abort.name = 'AbortError';
    mockFetch.mockRejectedValueOnce(abort);
    const second = renderHook(() => useReminderSlot());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(second.result.current.error).toBeNull();
  });

  it('saves a new slot optimistically', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ slot: 'night' }));
    const { result } = renderHook(() => useReminderSlot());
    await waitFor(() => expect(result.current.loading).toBe(false));

    mockFetch.mockResolvedValueOnce(jsonResponse({ slot: 'afternoon' }));
    await act(async () => { await result.current.changeSlot('afternoon'); });

    expect(result.current.slot).toBe('afternoon');
    expect(result.current.saving).toBe(false);
    expect(mockFetch).toHaveBeenLastCalledWith('/api/user/reminder-slot', expect.objectContaining({ method: 'PUT' }));
  });

  it('reverts on a failed save', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ slot: 'night' }));
    const { result } = renderHook(() => useReminderSlot());
    await waitFor(() => expect(result.current.loading).toBe(false));

    mockFetch.mockResolvedValueOnce(jsonResponse({}, false));
    await act(async () => { await result.current.changeSlot('morning'); });
    expect(result.current.slot).toBe('night');
    expect(result.current.error).toBe('No se pudo guardar tu franja');

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { await result.current.changeSlot('morning'); });
    expect(result.current.slot).toBe('night');
  });
});
