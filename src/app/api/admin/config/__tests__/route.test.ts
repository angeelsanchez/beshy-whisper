import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFrom, mockQueryBuilder } = vi.hoisted(() => {
  const mockGetServerSession = vi.fn();
  const mockQueryBuilder: Record<string, ReturnType<typeof vi.fn>> = {};
  mockQueryBuilder.select = vi.fn().mockReturnValue(mockQueryBuilder);
  mockQueryBuilder.order = vi.fn().mockResolvedValue({ data: [], error: null });
  mockQueryBuilder.update = vi.fn().mockReturnValue(mockQueryBuilder);
  mockQueryBuilder.eq = vi.fn().mockResolvedValue({ error: null });
  const mockFrom = vi.fn(() => mockQueryBuilder);
  return { mockGetServerSession, mockFrom, mockQueryBuilder };
});

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { GET, PATCH } from '../route';

const adminSession = {
  user: { id: '550e8400-e29b-41d4-a716-446655440000', role: 'admin' },
  expires: new Date(Date.now() + 86400000).toISOString(),
};
const userSession = { ...adminSession, user: { ...adminSession.user, role: 'user' } };

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/admin/config', { method: 'PATCH', body: JSON.stringify(body) });
}

describe('GET /api/admin/config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.select = vi.fn((columns: string, opts?: { count?: string; head?: boolean }) =>
      opts?.head ? Promise.resolve({ count: 3, error: null }) : mockQueryBuilder
    );
    mockQueryBuilder.order = vi.fn().mockResolvedValue({
      data: [{ key: 'founders_cap', value: 25, updated_at: '2026-01-01' }],
      error: null,
    });
  });

  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns 403 for non-admin', async () => {
    mockGetServerSession.mockResolvedValue(userSession);
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it('returns config and founders count for admin', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.config).toHaveLength(1);
    expect(body.foundersClaimed).toBe(3);
  });
});

describe('PATCH /api/admin/config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.update = vi.fn().mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.eq = vi.fn().mockResolvedValue({ error: null });
  });

  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const res = await PATCH(makePatchRequest({ key: 'founders_cap', value: 30 }));
    expect(res.status).toBe(401);
  });

  it('returns 403 for non-admin', async () => {
    mockGetServerSession.mockResolvedValue(userSession);
    const res = await PATCH(makePatchRequest({ key: 'founders_cap', value: 30 }));
    expect(res.status).toBe(403);
  });

  it('returns 400 for an unknown key', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    const res = await PATCH(makePatchRequest({ key: 'not_a_real_key', value: 30 }));
    expect(res.status).toBe(400);
  });

  it('updates the value for a valid key', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    const res = await PATCH(makePatchRequest({ key: 'founders_cap', value: 30 }));
    expect(res.status).toBe(200);
    expect(mockQueryBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ value: 30 }));
  });

  it('returns 500 when the update fails', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    mockQueryBuilder.eq = vi.fn().mockResolvedValue({ error: { message: 'db down' } });
    const res = await PATCH(makePatchRequest({ key: 'founders_enabled', value: false }));
    expect(res.status).toBe(500);
  });
});
