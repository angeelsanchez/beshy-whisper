import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { useBlockedUsers, resetBlockedUsersCache } from '../useBlockedUsers';

const mockFetch = vi.fn();

function respond(body: unknown, ok = true): void {
  mockFetch.mockResolvedValueOnce({ ok, json: () => Promise.resolve(body) });
}

describe('useBlockedUsers', () => {
  beforeEach(() => {
    resetBlockedUsersCache();
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
  });

  it('loads ids and exposes isHidden for both directions', async () => {
    respond({ blocked: ['a'], blockedBy: ['b'] });
    const { result } = renderHook(() => useBlockedUsers());
    await waitFor(() => expect(result.current.blocked.has('a')).toBe(true));
    expect(result.current.isHidden('a')).toBe(true);
    expect(result.current.isHidden('b')).toBe(true);
    expect(result.current.isHidden('c')).toBe(false);
    expect(result.current.isHidden(null)).toBe(false);
  });

  it('does not fetch when disabled', () => {
    const { result } = renderHook(() => useBlockedUsers(false));
    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.current.blocked.size).toBe(0);
  });

  it('shares the cache between hooks and dedupes within TTL', async () => {
    respond({ blocked: ['a'], blockedBy: [] });
    const first = renderHook(() => useBlockedUsers());
    await waitFor(() => expect(first.result.current.blocked.has('a')).toBe(true));
    const second = renderHook(() => useBlockedUsers());
    expect(second.result.current.blocked.has('a')).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('markBlocked / markUnblocked update every subscriber', async () => {
    respond({ blocked: [], blockedBy: [] });
    const a = renderHook(() => useBlockedUsers());
    const b = renderHook(() => useBlockedUsers());
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    act(() => a.result.current.markBlocked('x'));
    expect(b.result.current.isHidden('x')).toBe(true);
    act(() => a.result.current.markUnblocked('x'));
    expect(b.result.current.isHidden('x')).toBe(false);
  });

  it('ignores failed or malformed responses and network errors', async () => {
    respond({}, false);
    const { result } = renderHook(() => useBlockedUsers());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    respond({ blocked: 'nope' });
    await act(() => result.current.refresh());
    respond(null);
    await act(() => result.current.refresh());
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.refresh());
    expect(result.current.blocked.size).toBe(0);
  });

  it('refresh forces a reload', async () => {
    respond({ blocked: [], blockedBy: [] });
    const { result } = renderHook(() => useBlockedUsers());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    respond({ blocked: ['z'], blockedBy: [] });
    await act(() => result.current.refresh());
    expect(result.current.blocked.has('z')).toBe(true);
  });
});
