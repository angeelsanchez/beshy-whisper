import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockSelect, mockOrder } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockOrder: vi.fn(),
}));

vi.mock('@/lib/supabase', () => {
  const builder: Record<string, unknown> = {};
  builder.select = (columns: string) => { mockSelect(columns); return builder; };
  builder.eq = () => builder;
  builder.gte = () => builder;
  builder.lt = () => builder;
  builder.order = mockOrder;
  return { supabase: { from: () => builder } };
});

import { useOnThisDay } from '../useOnThisDay';

const memory = { id: 'e1', mensaje: 'Hace tiempo', fecha: '2026-09-20T10:00:00Z', franja: 'DIA', mood: null };

describe('useOnThisDay', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns no groups and does not query without a user', async () => {
    const { result } = renderHook(() => useOnThisDay(null));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.groups).toEqual([]);
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('selects an explicit column list without ip', async () => {
    mockOrder.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useOnThisDay('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(mockSelect).toHaveBeenCalledTimes(5);
    for (const [columns] of mockSelect.mock.calls) {
      expect(columns).toBe('id, mensaje, fecha, franja, mood');
      expect(columns).not.toMatch(/\bip\b|\*/);
    }
  });

  it('groups memories by period and skips periods with errors or no rows', async () => {
    mockOrder
      .mockResolvedValueOnce({ data: [memory], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'x' } })
      .mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useOnThisDay('user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.groups).toHaveLength(1);
    expect(result.current.groups[0]).toMatchObject({ label: 'Hace 1 mes', monthsAgo: 1 });
  });
});
