import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFrom, mockLoggerError, state } = vi.hoisted(() => {
  const state = {
    config: { data: [] as unknown[] | null, error: null as { message: string } | null },
    count: { count: 0 as number | null, error: null as { message: string } | null },
  };
  const mockFrom = vi.fn((table: string) => {
    if (table === 'app_config') {
      return { select: vi.fn(() => ({ in: vi.fn(() => Promise.resolve(state.config)) })) };
    }
    return { select: vi.fn(() => Promise.resolve(state.count)) };
  });
  return { mockFrom, mockLoggerError: vi.fn(), state };
});

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: mockLoggerError, warn: vi.fn() } }));

import { GET } from '../route';

beforeEach(() => {
  vi.clearAllMocks();
  state.config = {
    data: [
      { key: 'founders_cap', value: 25 },
      { key: 'founders_enabled', value: true },
    ],
    error: null,
  };
  state.count = { count: 7, error: null };
});

describe('GET /api/billing/founders', () => {
  it('returns cap, claimed and enabled with a 60s cache header', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cap: 25, claimed: 7, enabled: true });
    expect(res.headers.get('Cache-Control')).toContain('max-age=60');
  });

  it('reads only the founders keys and a head count of founders', async () => {
    await GET();
    expect(mockFrom).toHaveBeenCalledWith('app_config');
    expect(mockFrom).toHaveBeenCalledWith('founders');
  });

  it('reports enabled=false when the flag is off', async () => {
    state.config = { data: [{ key: 'founders_cap', value: 25 }, { key: 'founders_enabled', value: false }], error: null };
    const res = await GET();
    expect(await res.json()).toEqual({ cap: 25, claimed: 7, enabled: false });
  });

  it('treats missing config and null count as disabled with defaults', async () => {
    state.config = { data: null, error: null };
    state.count = { count: null, error: null };
    const res = await GET();
    expect(await res.json()).toEqual({ cap: 25, claimed: 0, enabled: false });
  });

  it('returns 500 without internal details when app_config fails', async () => {
    state.config = { data: null, error: { message: 'db down' } };
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'No disponible' });
    expect(mockLoggerError).toHaveBeenCalled();
  });

  it('returns 500 when the founders count fails', async () => {
    state.count = { count: null, error: { message: 'count failed' } };
    const res = await GET();
    expect(res.status).toBe(500);
  });
});
