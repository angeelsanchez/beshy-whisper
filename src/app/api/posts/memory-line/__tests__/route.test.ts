import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockBuilder } = vi.hoisted(() => {
  const mockBuilder: Record<string, ReturnType<typeof vi.fn>> = {};
  mockBuilder.select = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.eq = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.lt = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.order = vi.fn().mockReturnValue(mockBuilder);
  mockBuilder.limit = vi.fn();
  return { mockGetServerSession: vi.fn(), mockBuilder };
});

vi.mock('next-auth', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn(() => mockBuilder) } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { GET } from '../route';

const request = new NextRequest('http://localhost/api/posts/memory-line');

describe('GET /api/posts/memory-line', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: 'user-1' } });
    mockBuilder.select.mockReturnValue(mockBuilder);
    mockBuilder.eq.mockReturnValue(mockBuilder);
    mockBuilder.lt.mockReturnValue(mockBuilder);
    mockBuilder.order.mockReturnValue(mockBuilder);
  });

  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET(request)).status).toBe(401);
  });

  it('only reads the caller\'s own non-guest entries', async () => {
    mockBuilder.limit.mockResolvedValueOnce({ data: [], error: null });
    await GET(request);
    expect(mockBuilder.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(mockBuilder.eq).toHaveBeenCalledWith('guest', false);
  });

  it('returns null when there is nothing old enough', async () => {
    mockBuilder.limit.mockResolvedValueOnce({ data: [{ mensaje: '   ', fecha: '2026-01-01T00:00:00Z' }, null], error: null });
    expect(await (await GET(request)).json()).toEqual({ memory: null });
  });

  it('returns an excerpt and a relative age', async () => {
    const fecha = new Date(Date.now() - 20 * 86_400_000).toISOString();
    mockBuilder.limit.mockResolvedValueOnce({ data: [{ mensaje: 'Hoy respiré  hondo', fecha }], error: null });
    const json = await (await GET(request)).json();
    expect(json.memory).toEqual({ excerpt: 'Hoy respiré hondo', ago: 'hace 2 semanas' });
  });

  it('handles null data', async () => {
    mockBuilder.limit.mockResolvedValueOnce({ data: null, error: null });
    expect(await (await GET(request)).json()).toEqual({ memory: null });
  });

  it('returns 500 on DB error', async () => {
    mockBuilder.limit.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    expect((await GET(request)).status).toBe(500);
  });
});
