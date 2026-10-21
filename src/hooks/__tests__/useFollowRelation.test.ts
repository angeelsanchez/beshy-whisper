import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { mockLogger } = vi.hoisted(() => ({ mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useFollowRelation } from '../useFollowRelation';

const OTHER = '660e8400-e29b-41d4-a716-446655440001';
const mockFetch = vi.fn();
const json = (body: unknown, ok = true): Response => ({ ok, json: () => Promise.resolve(body) }) as unknown as Response;
const MUTUAL = { mutual: true, canMessage: true, canVisitTown: false };
const NONE = { mutual: false, canMessage: false, canVisitTown: false };

describe('useFollowRelation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the relation with the target', async () => {
    mockFetch.mockResolvedValue(json(MUTUAL));
    const { result } = renderHook(() => useFollowRelation(OTHER, true));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.relation).toEqual(MUTUAL);
    expect(String(mockFetch.mock.calls[0][0])).toBe(`/api/follows/relation?targetUserId=${OTHER}`);
  });

  it('refreshes after following or unfollowing that user only', async () => {
    mockFetch.mockResolvedValueOnce(json(NONE)).mockResolvedValueOnce(json(MUTUAL));
    const { result } = renderHook(() => useFollowRelation(OTHER, true));
    await waitFor(() => expect(result.current.relation).toEqual(NONE));

    act(() => {
      window.dispatchEvent(new CustomEvent('follow-changed', { detail: { targetUserId: 'someone-else' } }));
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new CustomEvent('follow-changed', { detail: { targetUserId: OTHER } }));
    });
    await waitFor(() => expect(result.current.relation).toEqual(MUTUAL));
  });

  it('gives no relation when the API fails, without a Sentry error', async () => {
    mockFetch.mockResolvedValueOnce(json({}, false));
    const { result } = renderHook(() => useFollowRelation(OTHER, true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.relation).toBeNull();

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    act(() => {
      window.dispatchEvent(new CustomEvent('follow-changed', { detail: { targetUserId: OTHER } }));
    });
    await waitFor(() => expect(mockLogger.warn).toHaveBeenCalled());
    expect(mockLogger.error).not.toHaveBeenCalled();
  });

  it('does not fetch when disabled (own profile, no session) or without target', () => {
    const disabled = renderHook(() => useFollowRelation(OTHER, false));
    expect(disabled.result.current).toEqual({ relation: null, loading: false });
    const noTarget = renderHook(() => useFollowRelation(null, true));
    expect(noTarget.result.current).toEqual({ relation: null, loading: false });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('drops an answer that arrives after unmount', async () => {
    let resolve: (value: Response) => void = () => undefined;
    mockFetch.mockReturnValue(new Promise<Response>((r) => { resolve = r; }));
    const { unmount } = renderHook(() => useFollowRelation(OTHER, true));
    unmount();
    await act(async () => {
      resolve(json(MUTUAL));
      await Promise.resolve();
    });
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });

  it('ignores an aborted request', async () => {
    mockFetch.mockImplementation((_url: string, init: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
    );
    const { unmount } = renderHook(() => useFollowRelation(OTHER, true));
    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });
});
