import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockUsable, mockTrack } = vi.hoisted(() => ({ mockUsable: vi.fn(), mockTrack: vi.fn() }));

vi.mock('@/lib/referrals', () => ({ isReferralCodeUsable: mockUsable }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { POST } from '../route';
import { verifyReferralCookie } from '@/lib/referral-cookie';

const SECRET = 'capture-secret-0123456789abcdef0123';

function post(body: string): NextRequest {
  return new NextRequest('http://localhost/api/referrals/capture', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

describe('POST /api/referrals/capture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXTAUTH_SECRET = SECRET;
    mockUsable.mockResolvedValue(true);
  });

  it('rejects invalid JSON and bodies', async () => {
    expect((await POST(post('nope'))).status).toBe(400);
    expect((await POST(post('{"code":""}'))).status).toBe(400);
  });

  it('returns 404 for malformed or unusable codes', async () => {
    expect((await POST(post('{"code":"<x>"}'))).status).toBe(404);
    mockUsable.mockResolvedValue(false);
    expect((await POST(post('{"code":"LUCIA10"}'))).status).toBe(404);
  });

  it('sets a signed httpOnly cookie and records the click', async () => {
    const res = await POST(post('{"code":"lucia10"}'));
    expect(res.status).toBe(200);
    const cookie = res.cookies.get('bsy_ref');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('lax');
    expect(await verifyReferralCookie(cookie?.value, SECRET)).toBe('LUCIA10');
    expect(mockTrack).toHaveBeenCalledWith(null, 'referral_click', { code: 'LUCIA10' });
  });

  it('returns 500 without a signing secret', async () => {
    delete process.env.NEXTAUTH_SECRET;
    expect((await POST(post('{"code":"LUCIA10"}'))).status).toBe(500);
  });
});
