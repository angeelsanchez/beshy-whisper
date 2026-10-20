import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockUnblockUser } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockUnblockUser: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/user-safety', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-safety')>()),
  unblockUser: mockUnblockUser,
}));

import { DELETE } from '../route';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const call = (userId: string): Promise<Response> =>
  DELETE(new NextRequest(`http://localhost/api/blocks/${userId}`, { method: 'DELETE' }), {
    params: Promise.resolve({ userId }),
  });

describe('DELETE /api/blocks/[userId]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  });

  it('401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await call(OTHER)).status).toBe(401);
  });

  it('400 on invalid id', async () => {
    expect((await call('nope')).status).toBe(400);
  });

  it('unblocks only for the session user', async () => {
    mockUnblockUser.mockResolvedValue({ ok: true, data: undefined });
    const res = await call(OTHER);
    expect(res.status).toBe(200);
    expect(mockUnblockUser).toHaveBeenCalledWith(ME, OTHER);
  });

  it('maps lib errors', async () => {
    mockUnblockUser.mockResolvedValue({ ok: false, code: 'db_error' });
    expect((await call(OTHER)).status).toBe(500);
  });
});
