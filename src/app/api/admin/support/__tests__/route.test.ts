import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockList, mockUpdate } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockList: vi.fn(),
  mockUpdate: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/support', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/support')>()),
  listSupportMessages: mockList,
  updateSupportMessage: mockUpdate,
}));

import { GET, PATCH } from '../route';

const ADMIN = '11111111-1111-4111-8111-111111111111';
const MSG = '22222222-2222-4222-8222-222222222222';

const getReq = (qs = ''): NextRequest => new NextRequest(`http://localhost/api/admin/support${qs}`);
const patchReq = (body: unknown, raw?: string): NextRequest =>
  new NextRequest('http://localhost/api/admin/support', {
    method: 'PATCH',
    body: raw ?? JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });

describe('/api/admin/support', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'admin' } });
  });

  it('401 without session, 403 for non-admins (GET and PATCH)', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET(getReq())).status).toBe(401);
    expect((await PATCH(patchReq({ id: MSG, status: 'closed' }))).status).toBe(401);
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'user' } });
    expect((await GET(getReq())).status).toBe(403);
    expect((await PATCH(patchReq({ id: MSG, status: 'closed' }))).status).toBe(403);
    expect(mockList).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('GET defaults to open and returns messages', async () => {
    mockList.mockResolvedValue({ ok: true, data: [] });
    const res = await GET(getReq());
    expect(res.status).toBe(200);
    expect(mockList).toHaveBeenCalledWith('open');
    expect(await res.json()).toEqual({ messages: [] });
  });

  it('GET 400 on invalid status, 500 on lib error', async () => {
    expect((await GET(getReq('?status=nope'))).status).toBe(400);
    mockList.mockResolvedValue({ ok: false, code: 'db_error' });
    expect((await GET(getReq('?status=answered'))).status).toBe(500);
    expect(mockList).toHaveBeenCalledWith('answered');
  });

  it('PATCH validates input', async () => {
    expect((await PATCH(patchReq(null, '{'))).status).toBe(400);
    expect((await PATCH(patchReq({ id: 'x', status: 'closed' }))).status).toBe(400);
    expect((await PATCH(patchReq({ id: MSG, status: 'open' }))).status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('PATCH updates and maps not_found to 404', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: true, data: undefined });
    const res = await PATCH(patchReq({ id: MSG, status: 'answered' }));
    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith({ id: MSG, status: 'answered' });
    mockUpdate.mockResolvedValueOnce({ ok: false, code: 'not_found' });
    expect((await PATCH(patchReq({ id: MSG, status: 'closed' }))).status).toBe(404);
  });
});
