import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockBuilder, mockLogger } = vi.hoisted(() => {
  const mockBuilder: Record<string, ReturnType<typeof vi.fn>> = {};
  mockBuilder.select = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.eq = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.gte = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.lt = vi.fn();
  mockBuilder.order = vi.fn();
  return { mockBuilder, mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } };
});

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn(() => mockBuilder) } }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { getUserStreakResult, checkUserTodayPosts } from '../streak';

const NOW = new Date(2026, 8, 23, 12, 0, 0);

function isoDaysAgo(n: number): string {
  return new Date(2026, 8, 23 - n, 9, 0, 0).toISOString();
}

describe('getUserStreakResult', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBuilder.select.mockReturnValue(mockBuilder);
    mockBuilder.eq.mockReturnValue(mockBuilder);
  });

  it('computes the silent streak from non-guest entries', async () => {
    mockBuilder.order.mockResolvedValueOnce({
      data: [{ fecha: isoDaysAgo(0) }, { fecha: isoDaysAgo(2) }, { fecha: isoDaysAgo(3) }],
      error: null,
    });
    const result = await getUserStreakResult('user-1', NOW);
    expect(result.streak).toBe(3);
    expect(mockBuilder.eq).toHaveBeenCalledWith('guest', false);
  });

  it('returns no streak on error or empty data', async () => {
    mockBuilder.order.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect((await getUserStreakResult('user-1', NOW)).status).toBe('none');
    mockBuilder.order.mockResolvedValueOnce({ data: [], error: null });
    expect((await getUserStreakResult('user-1', NOW)).streak).toBe(0);
  });

  it('logs and returns no streak when the query throws', async () => {
    mockBuilder.order.mockRejectedValueOnce(new Error('network'));
    expect((await getUserStreakResult('user-1', NOW)).streak).toBe(0);
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it('uses the current date by default', async () => {
    mockBuilder.order.mockResolvedValueOnce({ data: [{ fecha: new Date().toISOString() }], error: null });
    expect((await getUserStreakResult('user-1')).streak).toBe(1);
  });
});

describe('checkUserTodayPosts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBuilder.select.mockReturnValue(mockBuilder);
    mockBuilder.eq.mockReturnValue(mockBuilder);
    mockBuilder.gte.mockReturnValue(mockBuilder);
  });

  it('reports which franjas were written today', async () => {
    mockBuilder.lt.mockResolvedValueOnce({ data: [{ franja: 'DIA' }], error: null });
    expect(await checkUserTodayPosts('user-1')).toEqual({ hasDayPost: true, hasNightPost: false });
  });

  it('returns false/false on DB error', async () => {
    mockBuilder.lt.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect(await checkUserTodayPosts('user-1')).toEqual({ hasDayPost: false, hasNightPost: false });
  });

  it('handles null data without error', async () => {
    mockBuilder.lt.mockResolvedValueOnce({ data: null, error: null });
    expect(await checkUserTodayPosts('user-1')).toEqual({ hasDayPost: false, hasNightPost: false });
  });

  it('returns false/false when the query throws', async () => {
    mockBuilder.lt.mockRejectedValueOnce(new Error('network'));
    expect(await checkUserTodayPosts('user-1')).toEqual({ hasDayPost: false, hasNightPost: false });
  });
});
