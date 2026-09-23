import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockSession, mockList, mockCreate } = vi.hoisted(() => ({
  mockSession: vi.fn(),
  mockList: vi.fn(),
  mockCreate: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/affiliate-reports', () => ({ listAffiliatesForAdmin: mockList, createAffiliate: mockCreate }));

import { GET, POST } from '../route';

const ADMIN = { user: { id: 'a', role: 'admin' } };

function get(query = ''): NextRequest {
  return new NextRequest(`http://localhost/api/admin/affiliates${query}`);
}

function post(body: string): NextRequest {
  return new NextRequest('http://localhost/api/admin/affiliates', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
  });
}

const validBody = JSON.stringify({ name: 'Lucía', code: 'lucia10', commissionPct: 10, isBusiness: true });

describe('/api/admin/affiliates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession.mockResolvedValue(ADMIN);
  });

  it('rejects anonymous and non-admin users', async () => {
    mockSession.mockResolvedValue(null);
    expect((await GET(get())).status).toBe(401);
    mockSession.mockResolvedValue({ user: { id: 'u', role: 'user' } });
    expect((await GET(get())).status).toBe(403);
    expect((await POST(post(validBody))).status).toBe(403);
  });

  it('lists affiliates for the requested or current period', async () => {
    mockList.mockResolvedValue([]);
    const json = await (await GET(get('?period=2026-09'))).json();
    expect(json).toEqual({ period: '2026-09', affiliates: [] });
    await GET(get());
    expect(mockList).toHaveBeenLastCalledWith(expect.stringMatching(/^\d{4}-\d{2}$/));
  });

  it('validates the period and reports list errors', async () => {
    expect((await GET(get('?period=2026-13'))).status).toBe(400);
    mockList.mockResolvedValue(null);
    expect((await GET(get('?period=2026-09'))).status).toBe(500);
  });

  it('creates an affiliate with an uppercased code', async () => {
    mockCreate.mockResolvedValue({ id: 'af1' });
    const res = await POST(post(validBody));
    expect(res.status).toBe(201);
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ code: 'LUCIA10', isBusiness: true }));
  });

  it('only accepts invoicing (business) affiliates', async () => {
    const res = await POST(post(JSON.stringify({ name: 'Lucía', code: 'LUCIA10', isBusiness: false })));
    expect(res.status).toBe(400);
    expect((await res.json()).details.isBusiness).toBeDefined();
  });

  it('handles invalid JSON, taken codes and errors', async () => {
    expect((await POST(post('x'))).status).toBe(400);
    mockCreate.mockResolvedValue('code_taken');
    expect((await POST(post(validBody))).status).toBe(409);
    mockCreate.mockResolvedValue('error');
    expect((await POST(post(validBody))).status).toBe(500);
  });
});
