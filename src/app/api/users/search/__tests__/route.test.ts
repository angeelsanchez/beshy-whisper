import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFrom, mockGetHiddenUserIds } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFrom: vi.fn(),
  mockGetHiddenUserIds: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/user-safety', () => ({ getHiddenUserIds: mockGetHiddenUserIds }));

import { GET } from '../route';

const ME = '11111111-1111-4111-8111-111111111111';
const BLOCKED = '22222222-2222-4222-8222-222222222222';

type Result = { data: unknown; error: { message: string } | null; count?: number };

function chain(result: Result): Record<string, ReturnType<typeof vi.fn>> & PromiseLike<Result> {
  const b = {} as Record<string, ReturnType<typeof vi.fn>> & PromiseLike<Result>;
  for (const m of ['select', 'or', 'neq', 'not', 'range', 'order', 'eq', 'in']) b[m] = vi.fn(() => b);
  (b as { then: PromiseLike<Result>['then'] }).then = (res, rej) => Promise.resolve(result).then(res, rej);
  return b;
}

const req = (qs: string): NextRequest => new NextRequest(`http://localhost/api/users/search${qs}`);

describe('GET /api/users/search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  });

  it('401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET(req('?q=ana'))).status).toBe(401);
  });

  it('400 without query', async () => {
    expect((await GET(req(''))).status).toBe(400);
  });

  it('excludes users blocked in either direction', async () => {
    mockGetHiddenUserIds.mockResolvedValue(new Set([BLOCKED]));
    const users = chain({ data: [], error: null, count: 0 });
    mockFrom.mockReturnValueOnce(users);
    const res = await GET(req('?q=ana'));
    expect(res.status).toBe(200);
    expect(users.not).toHaveBeenCalledWith('id', 'in', `(${BLOCKED})`);
  });

  it('skips the exclusion filter when nobody is blocked and returns follow state', async () => {
    mockGetHiddenUserIds.mockResolvedValue(new Set());
    const users = chain({
      data: [{ id: 'u1', alias: 'ana', bsy_id: 'BSY1', name: 'Ana', profile_photo_url: null, bio: null }],
      error: null,
      count: 1,
    });
    mockFrom.mockReturnValueOnce(users).mockReturnValueOnce(chain({ data: [{ following_id: 'u1' }], error: null }));
    const body = await (await GET(req('?q=ana'))).json();
    expect(users.not).not.toHaveBeenCalled();
    expect(body.users[0].isFollowedByMe).toBe(true);
  });

  it('500 on db error', async () => {
    mockGetHiddenUserIds.mockResolvedValue(new Set());
    mockFrom.mockReturnValueOnce(chain({ data: null, error: { message: 'x' } }));
    expect((await GET(req('?q=ana'))).status).toBe(500);
  });
});
