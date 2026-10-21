import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockSubmit } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockSubmit: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/support', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/support')>()),
  submitSupportMessage: mockSubmit,
}));

import { POST } from '../route';

const USER = '11111111-1111-4111-8111-111111111111';
const VALID = { category: 'withdrawal', message: 'Quiero desistir', token: 'tok' };

function req(body: unknown, raw?: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('http://localhost/api/support', {
    method: 'POST',
    body: raw ?? JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('POST /api/support', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue(null);
    mockSubmit.mockResolvedValue({ ok: true, data: { id: 'm1' } });
  });

  it('400 on invalid JSON or invalid fields', async () => {
    expect((await POST(req(null, '{'))).status).toBe(400);
    const res = await POST(req({ ...VALID, category: 'refund', message: '' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.details).toHaveProperty('category');
    expect(body.details).toHaveProperty('message');
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('guest: passes email, no user id and the real client IP', async () => {
    const res = await POST(req({ ...VALID, email: 'ana@example.com' }, undefined, { 'x-real-ip': '203.0.113.7' }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockSubmit).toHaveBeenCalledWith({
      userId: null,
      email: 'ana@example.com',
      category: 'withdrawal',
      message: 'Quiero desistir',
      token: 'tok',
      ip: '203.0.113.7',
    });
  });

  it('signed in: uses the session user id, never one from the body', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: USER } });
    const res = await POST(req({ ...VALID, userId: 'attacker' }));
    expect(res.status).toBe(201);
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ userId: USER, email: undefined }));
  });

  it('maps lib errors to their status and message', async () => {
    mockSubmit.mockResolvedValueOnce({ ok: false, code: 'email_required' });
    const missing = await POST(req(VALID));
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toBe('Escribe un email para poder responderte');

    mockSubmit.mockResolvedValueOnce({ ok: false, code: 'rate_limited' });
    expect((await POST(req(VALID))).status).toBe(429);
    mockSubmit.mockResolvedValueOnce({ ok: false, code: 'recaptcha_failed' });
    expect((await POST(req(VALID))).status).toBe(400);
    mockSubmit.mockResolvedValueOnce({ ok: false, code: 'db_error' });
    const failed = await POST(req(VALID));
    expect(failed.status).toBe(500);
    expect(JSON.stringify(await failed.json())).not.toMatch(/supabase|postgres/i);
  });
});
