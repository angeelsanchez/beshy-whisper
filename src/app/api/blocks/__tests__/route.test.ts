import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockBlockUser, mockGetBlockRelations } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockBlockUser: vi.fn(),
  mockGetBlockRelations: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/user-safety', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-safety')>()),
  blockUser: mockBlockUser,
  getBlockRelations: mockGetBlockRelations,
}));

import { GET, POST } from '../route';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function req(body: unknown, raw?: string): NextRequest {
  return new NextRequest('http://localhost/api/blocks', {
    method: 'POST',
    body: raw ?? JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('GET /api/blocks', () => {
  beforeEach(() => vi.clearAllMocks());

  it('401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('returns only ids for the viewer, not cacheable', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: ME } });
    mockGetBlockRelations.mockResolvedValue({ blocked: [OTHER], blockedBy: [] });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ blocked: [OTHER], blockedBy: [] });
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(mockGetBlockRelations).toHaveBeenCalledWith(ME);
  });
});

describe('POST /api/blocks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  });

  it('401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await POST(req({ targetUserId: OTHER }))).status).toBe(401);
  });

  it('400 on invalid JSON and invalid id', async () => {
    expect((await POST(req(null, 'x'))).status).toBe(400);
    expect((await POST(req({ targetUserId: 'nope' }))).status).toBe(400);
  });

  it('201 on success, blocker is the session user', async () => {
    mockBlockUser.mockResolvedValue({ ok: true, data: undefined });
    const res = await POST(req({ targetUserId: OTHER }));
    expect(res.status).toBe(201);
    expect(mockBlockUser).toHaveBeenCalledWith(ME, OTHER);
  });

  it('400 when blocking self', async () => {
    mockBlockUser.mockResolvedValue({ ok: false, code: 'self' });
    expect((await POST(req({ targetUserId: ME }))).status).toBe(400);
  });

  it('500 on unexpected exception', async () => {
    mockBlockUser.mockRejectedValue(new Error('boom'));
    expect((await POST(req({ targetUserId: OTHER }))).status).toBe(500);
  });
});
