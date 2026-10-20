import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockCreateReport } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockCreateReport: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/user-safety', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-safety')>()),
  createReport: mockCreateReport,
}));

import { POST } from '../route';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function req(body: unknown, raw?: string): NextRequest {
  return new NextRequest('http://localhost/api/reports', {
    method: 'POST',
    body: raw ?? JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('POST /api/reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  });

  it('401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await POST(req({}))).status).toBe(401);
  });

  it('400 on invalid JSON', async () => {
    expect((await POST(req(null, '{bad'))).status).toBe(400);
  });

  it('400 on invalid body with field errors', async () => {
    const res = await POST(req({ targetUserId: OTHER, reason: 'nope' }));
    expect(res.status).toBe(400);
    expect((await res.json()).details.reason).toBeDefined();
  });

  it('uses the session user as reporter (ignores body reporterId)', async () => {
    mockCreateReport.mockResolvedValue({ ok: true, data: { id: 'r1' } });
    const res = await POST(req({ targetUserId: OTHER, reason: 'spam', reporterId: OTHER }));
    expect(res.status).toBe(201);
    expect(mockCreateReport).toHaveBeenCalledWith({ reporterId: ME, targetUserId: OTHER, reason: 'spam' });
  });

  it.each([
    ['self', 400],
    ['not_found', 404],
    ['rate_limited', 429],
    ['db_error', 500],
  ])('maps %s to %i', async (code, status) => {
    mockCreateReport.mockResolvedValue({ ok: false, code });
    expect((await POST(req({ targetUserId: OTHER, reason: 'spam' }))).status).toBe(status);
  });

  it('500 on unexpected exception', async () => {
    mockCreateReport.mockRejectedValue(new Error('boom'));
    expect((await POST(req({ targetUserId: OTHER, reason: 'spam' }))).status).toBe(500);
  });
});
