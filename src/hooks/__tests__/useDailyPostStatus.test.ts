import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockSelect, mockLt, mockLogger, sessionValue } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockLt: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  sessionValue: { session: { user: { id: 'user-1' } } },
}));

vi.mock('@/lib/supabase', () => {
  const builder: Record<string, unknown> = {};
  builder.select = (columns: string) => { mockSelect(columns); return builder; };
  builder.eq = () => builder;
  builder.gte = () => builder;
  builder.lt = mockLt;
  return { supabase: { from: () => builder } };
});
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => sessionValue }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { useDailyPostStatus } from '../useDailyPostStatus';

describe('useDailyPostStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionValue.session = { user: { id: 'user-1' } };
  });

  it('reads only the franja column of entries (never ip)', async () => {
    mockLt.mockResolvedValue({ data: [{ franja: 'DIA' }], error: null });
    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(mockSelect).toHaveBeenCalledWith('franja');
    expect(result.current.hasDayPost).toBe(true);
    expect(result.current.hasNightPost).toBe(false);
  });

  it('stops loading without querying when there is no session', async () => {
    sessionValue.session = null as unknown as { user: { id: string } };
    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('logs and stops loading when the query fails', async () => {
    mockLt.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useDailyPostStatus());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockLogger.error).toHaveBeenCalled();
    expect(result.current.hasDayPost).toBe(false);
  });
});
