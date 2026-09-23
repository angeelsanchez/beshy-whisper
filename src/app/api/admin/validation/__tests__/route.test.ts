import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetServerSession, mockFrom } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFrom: vi.fn(),
}));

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

const eventRows = [
  { name: 'whisper_created', user_id: 'u1' },
  { name: 'whisper_created', user_id: 'u2' },
  { name: 'whisper_created', user_id: 'u1' },
  { name: 'founder_granted', user_id: 'u1' },
  { name: 'trial_started', user_id: 'u2' },
  { name: 'subscribed', user_id: 'u2' },
];

function makeChain(table: string) {
  if (table === 'product_events') {
    return { select: vi.fn().mockReturnValue({ gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: eventRows, error: null }) }) }) };
  }
  return { select: vi.fn().mockResolvedValue({ data: [{ plan_code: 'pro' }, { plan_code: 'free' }], error: null }) };
}

describe('GET /api/admin/validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation(makeChain);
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

  it('returns DAU by feature, funnel and tier mix for admin', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dauByFeature.whisper_created).toBe(2);
    expect(body.funnel).toEqual({ activated: 2, trialing: 1, subscribed: 1 });
    expect(body.tierMix).toEqual({ pro: 1, free: 1 });
  });

  it('returns 500 when a query errors', async () => {
    mockGetServerSession.mockResolvedValue(adminSession);
    mockFrom.mockImplementation((table: string) =>
      table === 'product_events'
        ? { select: vi.fn().mockReturnValue({ gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: null, error: { message: 'boom' } }) }) }) }
        : makeChain(table)
    );
    const res = await GET();
    expect(res.status).toBe(500);
  });
});
