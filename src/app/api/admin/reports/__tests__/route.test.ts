import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockListReports, mockUpdateReport } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockListReports: vi.fn(),
  mockUpdateReport: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/user-safety', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-safety')>()),
  listReports: mockListReports,
  updateReport: mockUpdateReport,
}));

import { GET, PATCH } from '../route';

const ADMIN = '11111111-1111-4111-8111-111111111111';
const REPORT = '22222222-2222-4222-8222-222222222222';

const getReq = (qs = ''): NextRequest => new NextRequest(`http://localhost/api/admin/reports${qs}`);
const patchReq = (body: unknown, raw?: string): NextRequest =>
  new NextRequest('http://localhost/api/admin/reports', {
    method: 'PATCH',
    body: raw ?? JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });

describe('/api/admin/reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'admin' } });
  });

  it('401 without session, 403 for non-admin (GET and PATCH)', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET(getReq())).status).toBe(401);
    mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, role: 'user' } });
    expect((await GET(getReq())).status).toBe(403);
    expect((await PATCH(patchReq({ reportId: REPORT, status: 'reviewed' }))).status).toBe(403);
    expect(mockListReports).not.toHaveBeenCalled();
    expect(mockUpdateReport).not.toHaveBeenCalled();
  });

  it('GET defaults to open', async () => {
    mockListReports.mockResolvedValue({ ok: true, data: [] });
    const res = await GET(getReq());
    expect(res.status).toBe(200);
    expect(mockListReports).toHaveBeenCalledWith('open');
    expect(await res.json()).toEqual({ reports: [] });
  });

  it('GET 400 on invalid status, 500 on lib error', async () => {
    expect((await GET(getReq('?status=nope'))).status).toBe(400);
    mockListReports.mockResolvedValue({ ok: false, code: 'db_error' });
    expect((await GET(getReq('?status=reviewed'))).status).toBe(500);
  });

  it('PATCH validates input', async () => {
    expect((await PATCH(patchReq(null, '{'))).status).toBe(400);
    expect((await PATCH(patchReq({ reportId: 'x', status: 'reviewed' }))).status).toBe(400);
  });

  it('PATCH updates with admin id', async () => {
    mockUpdateReport.mockResolvedValue({ ok: true, data: undefined });
    const res = await PATCH(patchReq({ reportId: REPORT, status: 'actioned', hideEntry: true }));
    expect(res.status).toBe(200);
    expect(mockUpdateReport).toHaveBeenCalledWith({ adminId: ADMIN, reportId: REPORT, status: 'actioned', hideEntry: true });
  });

  it('PATCH maps not_found to 404', async () => {
    mockUpdateReport.mockResolvedValue({ ok: false, code: 'not_found' });
    expect((await PATCH(patchReq({ reportId: REPORT, status: 'reviewed' }))).status).toBe(404);
  });
});
