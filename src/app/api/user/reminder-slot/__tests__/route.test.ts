import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFrom, mockTrack } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFrom: vi.fn(),
  mockTrack: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));

import { GET, PUT } from '../route';

const SESSION = { user: { id: 'user-1' } };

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
  builder.eq = vi.fn().mockResolvedValue(result);
  return builder;
}

function putRequest(body: string): NextRequest {
  return new NextRequest('http://localhost/api/user/reminder-slot', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

const getRequest = new NextRequest('http://localhost/api/user/reminder-slot');

describe('/api/user/reminder-slot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue(SESSION);
  });

  describe('GET', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await GET(getRequest)).status).toBe(401);
    });

    it('returns the stored slot', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: { reminder_slot: 'morning' }, error: null }));
      const res = await GET(getRequest);
      expect(await res.json()).toEqual({ slot: 'morning' });
    });

    it('falls back to the default slot when unset', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: { reminder_slot: null }, error: null }));
      const res = await GET(getRequest);
      expect(await res.json()).toEqual({ slot: 'night' });
    });

    it('returns 500 on DB error', async () => {
      mockFrom.mockReturnValue(selectBuilder({ data: null, error: { message: 'boom' } }));
      expect((await GET(getRequest)).status).toBe(500);
    });
  });

  describe('PUT', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await PUT(putRequest('{"slot":"night"}'))).status).toBe(401);
    });

    it('returns 400 on invalid JSON', async () => {
      expect((await PUT(putRequest('not json'))).status).toBe(400);
    });

    it('returns 400 on unknown slot', async () => {
      const res = await PUT(putRequest('{"slot":"midnight"}'));
      expect(res.status).toBe(400);
      expect((await res.json()).details.slot).toBeDefined();
    });

    it('updates only the session user and tracks the change', async () => {
      const builder = updateBuilder({ error: null });
      mockFrom.mockReturnValue(builder);
      const res = await PUT(putRequest('{"slot":"afternoon"}'));
      expect(res.status).toBe(200);
      expect(builder.update).toHaveBeenCalledWith({ reminder_slot: 'afternoon' });
      expect(builder.eq).toHaveBeenCalledWith('id', 'user-1');
      expect(mockTrack).toHaveBeenCalledWith('user-1', 'notification_slot_changed', { slot: 'afternoon' });
    });

    it('returns 500 on DB error without tracking', async () => {
      mockFrom.mockReturnValue(updateBuilder({ error: { message: 'boom' } }));
      const res = await PUT(putRequest('{"slot":"night"}'));
      expect(res.status).toBe(500);
      expect(mockTrack).not.toHaveBeenCalled();
    });
  });
});
