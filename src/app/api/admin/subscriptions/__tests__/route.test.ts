import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetServerSession, mockFrom, mockQueryBuilder } = vi.hoisted(() => {
  const mockGetServerSession = vi.fn();
  const mockQueryBuilder: Record<string, ReturnType<typeof vi.fn>> = {};
  mockQueryBuilder.select = vi.fn((columns: string, opts?: { count?: string; head?: boolean }) =>
    opts?.head ? Promise.resolve({ count: 2, error: null }) : mockQueryBuilder
  );
  mockQueryBuilder.order = vi.fn().mockReturnValue(mockQueryBuilder);
  mockQueryBuilder.limit = vi.fn().mockResolvedValue({
    data: [
      { user_id: 'u1', plan_code: 'pro', status: 'active' },
      { user_id: 'u2', plan_code: 'free', status: 'none' },
    ],
    error: null,
  });
  const mockFrom = vi.fn(() => mockQueryBuilder);
  return { mockGetServerSession, mockFrom, mockQueryBuilder };
});

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { GET } from '../route';

const adminSession = {
  user: { id: '550e8400-e29b-41d4-a716-446655440000', role: 'admin' },
  expires: new Date(Date.now() + 86400000).toISOString(),
};
const userSession = { ...adminSession, user: { ...adminSession.user, role: 'user' } };

describe('GET /api/admin/subscriptions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.select = vi.fn((columns: string, opts?: { count?: string; head?: boolean }) =>
      opts?.head ? Promise.resolve({ count: 2, error: null }) : mockQueryBuilder
    );
    mockQueryBuilder.order = vi.fn().mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.limit = vi.fn().mockResolvedValue({
      data: [
        { user_id: 'u1', plan_code: 'pro', status: 'active' },
        { user_id: 'u2', plan_code: 'free', status: 'none' },
      ],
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

  it('returns subscriptions with a computed tier mix', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.subscriptions).toHaveLength(2);
    expect(body.tierMix).toEqual({ pro: 1, free: 1 });
    expect(body.foundersClaimed).toBe(2);
  });
});
