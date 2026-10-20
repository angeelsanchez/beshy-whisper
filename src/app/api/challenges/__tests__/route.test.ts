import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFrom } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { GET, PATCH, POST } from '../route';

const ADMIN = '11111111-1111-4111-8111-111111111111';
const CHALLENGE = '33333333-3333-4333-8333-333333333333';

const jsonReq = (method: string, body: unknown, raw?: string): NextRequest =>
  new NextRequest('http://localhost/api/challenges', {
    method,
    body: raw ?? JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });

function updateChain(result: { data: unknown; error: unknown }) {
  const chain = {
    update: vi.fn(),
    eq: vi.fn(),
    select: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  chain.update.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.select.mockReturnValue(chain);
  return chain;
}

describe('/api/challenges', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'admin' } });
  });

  describe('PATCH (toggle active)', () => {
    it('401 without session and 403 for non-admin', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await PATCH(jsonReq('PATCH', { challengeId: CHALLENGE, isActive: false }))).status).toBe(401);
      mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'user' } });
      expect((await PATCH(jsonReq('PATCH', { challengeId: CHALLENGE, isActive: false }))).status).toBe(403);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('400 on malformed JSON or invalid fields', async () => {
      expect((await PATCH(jsonReq('PATCH', null, '{'))).status).toBe(400);
      const res = await PATCH(jsonReq('PATCH', { challengeId: 'x', isActive: 'yes' }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.details).toHaveProperty('challengeId');
      expect(body.details).toHaveProperty('isActive');
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('updates is_active with the service role', async () => {
      const chain = updateChain({ data: { id: CHALLENGE, is_active: false }, error: null });
      mockFrom.mockReturnValue(chain);
      const res = await PATCH(jsonReq('PATCH', { challengeId: CHALLENGE, isActive: false }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ challenge: { id: CHALLENGE, is_active: false } });
      expect(mockFrom).toHaveBeenCalledWith('challenges');
      expect(chain.update).toHaveBeenCalledWith({ is_active: false });
      expect(chain.eq).toHaveBeenCalledWith('id', CHALLENGE);
    });

    it('404 when the challenge does not exist, 500 on DB error', async () => {
      mockFrom.mockReturnValue(updateChain({ data: null, error: null }));
      expect((await PATCH(jsonReq('PATCH', { challengeId: CHALLENGE, isActive: true }))).status).toBe(404);
      mockFrom.mockReturnValue(updateChain({ data: null, error: { message: 'boom' } }));
      const res = await PATCH(jsonReq('PATCH', { challengeId: CHALLENGE, isActive: true }));
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('boom');
    });
  });

  describe('GET', () => {
    it('401/403 guards and lists challenges for admins', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await GET()).status).toBe(401);
      mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'user' } });
      expect((await GET()).status).toBe(403);

      mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'admin' } });
      const chain = { select: vi.fn(), order: vi.fn(), limit: vi.fn().mockResolvedValue({ data: [{ id: CHALLENGE }], error: null }) };
      chain.select.mockReturnValue(chain);
      chain.order.mockReturnValue(chain);
      mockFrom.mockReturnValue(chain);
      const res = await GET();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ challenges: [{ id: CHALLENGE }] });

      chain.limit.mockResolvedValue({ data: null, error: { message: 'x' } });
      expect((await GET()).status).toBe(500);
    });
  });

  describe('POST', () => {
    const valid = {
      title: 'Reto',
      description: 'Descripción del reto',
      theme: null,
      start_date: '2026-10-20',
      end_date: '2026-10-27',
    };

    it('401/403 guards and 400 on invalid body', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await POST(jsonReq('POST', valid))).status).toBe(401);
      mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'user' } });
      expect((await POST(jsonReq('POST', valid))).status).toBe(403);
      mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'admin' } });
      expect((await POST(jsonReq('POST', null, '{'))).status).toBe(400);
      expect((await POST(jsonReq('POST', { title: '' }))).status).toBe(400);
    });

    it('creates an active challenge, 500 on DB error', async () => {
      const chain = { insert: vi.fn(), select: vi.fn(), single: vi.fn().mockResolvedValue({ data: { id: CHALLENGE }, error: null }) };
      chain.insert.mockReturnValue(chain);
      chain.select.mockReturnValue(chain);
      mockFrom.mockReturnValue(chain);
      const res = await POST(jsonReq('POST', valid));
      expect(res.status).toBe(201);
      expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({ is_active: true, theme: null }));

      chain.single.mockResolvedValue({ data: null, error: { message: 'x' } });
      expect((await POST(jsonReq('POST', valid))).status).toBe(500);
    });
  });
});
