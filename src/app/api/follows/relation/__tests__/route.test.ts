import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  checkVisitAccess: vi.fn(),
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ checkVisitAccess: mocks.checkVisitAccess }));

import { GET } from '../route';

const ME = '550e8400-e29b-41d4-a716-446655440000';
const OTHER = '660e8400-e29b-41d4-a716-446655440001';

function request(target: string | null): NextRequest {
  const url = new URL('http://localhost/api/follows/relation');
  if (target !== null) url.searchParams.set('targetUserId', target);
  return new NextRequest(url);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue({ user: { id: ME } });
  mocks.checkVisitAccess.mockResolvedValue({ ok: true, ownerName: 'Bruno', settings: {} });
});

describe('GET /api/follows/relation', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET(request(OTHER))).status).toBe(401);
    expect(mocks.checkVisitAccess).not.toHaveBeenCalled();
  });

  it('returns 400 for a missing or malformed target', async () => {
    expect((await GET(request(null))).status).toBe(400);
    const res = await GET(request('not-a-uuid'));
    expect(res.status).toBe(400);
    expect((await res.json()).details).toHaveProperty('targetUserId');
    expect(mocks.checkVisitAccess).not.toHaveBeenCalled();
  });

  it('checks from the session user, never from a client-supplied viewer', async () => {
    const res = await GET(request(OTHER));
    expect(mocks.checkVisitAccess).toHaveBeenCalledWith(ME, OTHER);
    expect(await res.json()).toEqual({ mutual: true, canMessage: true, canVisitTown: true });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('mutual friends with visits closed can write but not visit', async () => {
    mocks.checkVisitAccess.mockResolvedValue({ ok: false, reason: 'closed' });
    expect(await (await GET(request(OTHER))).json()).toEqual({ mutual: true, canMessage: true, canVisitTown: false });
  });

  it('a block answers exactly like no mutual follow and leaks no names', async () => {
    mocks.checkVisitAccess.mockResolvedValue({ ok: false, reason: 'not_found' });
    const blocked = await (await GET(request(OTHER))).json();
    mocks.checkVisitAccess.mockResolvedValue({ ok: false, reason: 'not_mutual' });
    const notMutual = await (await GET(request(OTHER))).json();
    expect(blocked).toEqual(notMutual);
    expect(notMutual).toEqual({ mutual: false, canMessage: false, canVisitTown: false });
    mocks.checkVisitAccess.mockResolvedValue({ ok: true, ownerName: 'Bruno', settings: {} });
    expect(JSON.stringify(await (await GET(request(OTHER))).json())).not.toContain('Bruno');
  });

  it('returns 500 without internals when the check throws', async () => {
    mocks.checkVisitAccess.mockRejectedValue(new Error('db down'));
    const res = await GET(request(OTHER));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Error interno' });
    mocks.checkVisitAccess.mockRejectedValue('db');
    expect((await GET(request(OTHER))).status).toBe(500);
  });
});
