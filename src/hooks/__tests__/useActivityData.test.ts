import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockOrder, mockLogger } = vi.hoisted(() => ({
  mockOrder: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase', () => {
  const builder: Record<string, unknown> = {};
  builder.select = () => builder;
  builder.eq = () => builder;
  builder.gte = () => builder;
  builder.order = mockOrder;
  return { supabase: { from: () => builder } };
});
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
  });

  it('computes the silent streak, tolerating one missed day', async () => {
    mockOrder.mockResolvedValueOnce({
      data: [
        { fecha: localNoonDaysAgo(3), franja: 'DIA' },
        { fecha: localNoonDaysAgo(2), franja: 'NOCHE' },
        { fecha: localNoonDaysAgo(0), franja: 'DIA' },
      ],
      error: null,
    });
    const { result } = renderHook(() => useActivityData('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.totalPosts).toBe(3);
    expect(result.current.streak).toBeGreaterThanOrEqual(2);
    expect(result.current.streakStatus).toBe('active');
    const today = result.current.days[result.current.days.length - 1];
    expect(today.hasDayPost).toBe(true);
  });

  it('stops loading and logs on query error', async () => {
    mockOrder.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    const { result } = renderHook(() => useActivityData('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it('stops loading and logs on unexpected throw', async () => {
    mockOrder.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useActivityData('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockLogger.error).toHaveBeenCalledWith('Unexpected error fetching activity data', expect.any(Object));
  });
});
