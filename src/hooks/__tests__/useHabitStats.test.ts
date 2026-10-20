import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { mockUseAuthSession } = vi.hoisted(() => ({ mockUseAuthSession: vi.fn() }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mockUseAuthSession }));

import { useHabitStats } from '../useHabitStats';

const fetchMock = vi.fn();
globalThis.fetch = fetchMock;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  fetchMock.mockReset();
  mockUseAuthSession.mockReturnValue({ session: { user: { id: 'u1' } } });
});

describe('useHabitStats', () => {
  it('does not fetch without a session', async () => {
    mockUseAuthSession.mockReturnValue({ session: null });
    const { result } = renderHook(() => useHabitStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads stats and the plan window flags', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ stats: [{ habitId: 'h1' }], windowDays: 30, windowLimited: true }));
    const { result } = renderHook(() => useHabitStats('h1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith('/api/habits/stats?habitId=h1');
    expect(result.current.stats).toEqual([{ habitId: 'h1' }]);
    expect(result.current.windowLimited).toBe(true);
    expect(result.current.windowDays).toBe(30);
    expect(result.current.getStatForHabit('h1')).toEqual({ habitId: 'h1' });
    expect(result.current.getStatForHabit('x')).toBeUndefined();
  });

  it('treats an unlimited window (Pro) as not limited', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ stats: [], windowDays: null, windowLimited: false }));
    const { result } = renderHook(() => useHabitStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.windowLimited).toBe(false);
    expect(result.current.windowDays).toBeNull();
  });

  it('keeps empty stats on errors or a missing list', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    const { result } = renderHook(() => useHabitStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats).toEqual([]);

    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.stats).toEqual([]);

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.windowLimited).toBe(false);
  });

  it('refetches on window focus and habits-changed', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ stats: [] }));
    const { result } = renderHook(() => useHabitStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = fetchMock.mock.calls.length;
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('habits-changed'));
    });
    expect(fetchMock.mock.calls.length).toBe(before + 2);
  });
});
