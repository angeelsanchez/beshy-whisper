import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFrom, mockLoggerError } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFrom: vi.fn(),
  mockLoggerError: vi.fn(),
}));

vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('next-auth', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: mockLoggerError, warn: vi.fn() } }));

import { GET, POST } from '../route';

const SESSION = { user: { id: 'user-1' } };
const MISSING_COLUMN = { code: '42703', message: 'column users.onboarded_at does not exist' };

function selectBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.maybeSingle = vi.fn().mockResolvedValue(result);
  return builder;
}

function updateBuilder(result: { error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  builder.update = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.is = vi.fn().mockResolvedValue(result);
  return builder;
}

function postRequest(body: string): NextRequest {
  return new NextRequest('http://localhost/api/user/onboarding', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

const getRequest = new NextRequest('http://localhost/api/user/onboarding');

describe('/api/user/onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue(SESSION);
  });

  describe('GET', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await GET(getRequest)).status).toBe(401);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('asks for onboarding when the flag is unset', async () => {
      const builder = selectBuilder({ data: { onboarded_at: null }, error: null });
      mockFrom.mockReturnValue(builder);
      const res = await GET(getRequest);
      expect(await res.json()).toEqual({ needsOnboarding: true });
      expect(builder.eq).toHaveBeenCalledWith('id', 'user-1');
    });

    it('does not ask again once onboarded', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: { onboarded_at: '2026-10-21T09:00:00Z' }, error: null }));
      expect(await (await GET(getRequest)).json()).toEqual({ needsOnboarding: false });
    });

    it('does not ask when the user row is missing', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: null, error: null }));
      expect(await (await GET(getRequest)).json()).toEqual({ needsOnboarding: false });
    });

    it('answers null when the migration is not applied', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: null, error: MISSING_COLUMN }));
      const res = await GET(getRequest);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ needsOnboarding: null });
      expect(mockLoggerError).not.toHaveBeenCalled();
    });

    it('returns 500 on other DB errors without leaking details', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: null, error: { code: '08006', message: 'connection lost' } }));
      const res = await GET(getRequest);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'Error interno' });
      expect(mockLoggerError).toHaveBeenCalled();
    });
  });

  describe('POST', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await POST(postRequest('{"choice":"write"}'))).status).toBe(401);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('returns 400 on invalid JSON', async () => {
      expect((await POST(postRequest('{oops'))).status).toBe(400);
    });

    it('returns 400 with field errors on an unknown pillar', async () => {
      const res = await POST(postRequest('{"choice":"admin"}'));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.details.choice).toBeDefined();
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('stores the first completion only, for the session user', async () => {
      const builder = updateBuilder({ error: null });
      mockFrom.mockReturnValue(builder);
      const res = await POST(postRequest('{"choice":"frog"}'));
      expect(await res.json()).toEqual({ persisted: true });
      expect(builder.update).toHaveBeenCalledWith(
        expect.objectContaining({ onboarding_choice: 'frog', onboarded_at: expect.any(String) }),
      );
      expect(builder.eq).toHaveBeenCalledWith('id', 'user-1');
      expect(builder.is).toHaveBeenCalledWith('onboarded_at', null);
    });

    it('accepts a skipped onboarding without choice', async () => {
      const builder = updateBuilder({ error: null });
      mockFrom.mockReturnValue(builder);
      expect((await POST(postRequest('{"choice":null}'))).status).toBe(200);
      expect(builder.update).toHaveBeenCalledWith(expect.objectContaining({ onboarding_choice: null }));
    });

    it('reports persisted=false when the migration is not applied', async () => {
      mockFrom.mockReturnValue(updateBuilder({ error: { code: 'PGRST204', message: 'schema cache' } }));
      const res = await POST(postRequest('{"choice":"focus"}'));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ persisted: false });
    });

    it('returns 500 on other DB errors', async () => {
      mockFrom.mockReturnValue(updateBuilder({ error: { code: '08006', message: 'boom' } }));
      const res = await POST(postRequest('{"choice":"habit"}'));
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'Error interno' });
    });
  });
});
