import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFrom, mockDelete, mockEq, mockSelect, mockInfo, mockError } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFrom: vi.fn(),
  mockDelete: vi.fn(),
  mockEq: vi.fn(),
  mockSelect: vi.fn(),
  mockInfo: vi.fn(),
  mockError: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { error: mockError, warn: vi.fn(), info: mockInfo } }));

import { DELETE } from '../route';

const ADMIN = '11111111-1111-4111-8111-111111111111';
const ENTRY = '22222222-2222-4222-8222-222222222222';

const call = (entryId: string) =>
  DELETE(new NextRequest(`http://localhost/api/admin/entries/${entryId}`, { method: 'DELETE' }), {
    params: Promise.resolve({ entryId }),
  });

describe('DELETE /api/admin/entries/[entryId]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'admin' } });
    mockFrom.mockReturnValue({ delete: mockDelete });
    mockDelete.mockReturnValue({ eq: mockEq });
    mockEq.mockReturnValue({ select: mockSelect });
    mockSelect.mockResolvedValue({ data: [{ id: ENTRY }], error: null });
  });

  it('401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await call(ENTRY)).status).toBe(401);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('403 for non-admin users', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'user' } });
    expect((await call(ENTRY)).status).toBe(403);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('400 for a non-uuid id', async () => {
    const res = await call('not-a-uuid');
    expect(res.status).toBe(400);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('deletes the entry with the service role and logs the admin action', async () => {
    const res = await call(ENTRY);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(mockFrom).toHaveBeenCalledWith('entries');
    expect(mockEq).toHaveBeenCalledWith('id', ENTRY);
    expect(mockSelect).toHaveBeenCalledWith('id');
    expect(mockInfo).toHaveBeenCalledWith('Admin deleted entry', { adminId: ADMIN, entryId: ENTRY });
  });

  it('404 when nothing was deleted', async () => {
    mockSelect.mockResolvedValue({ data: [], error: null });
    expect((await call(ENTRY)).status).toBe(404);
    mockSelect.mockResolvedValue({ data: null, error: null });
    expect((await call(ENTRY)).status).toBe(404);
  });

  it('500 without leaking the DB error', async () => {
    mockSelect.mockResolvedValue({ data: null, error: { message: 'secret detail' } });
    const res = await call(ENTRY);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret detail');
    expect(mockError).toHaveBeenCalled();
  });
});
