import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockSession, mockRows } = vi.hoisted(() => ({ mockSession: vi.fn(), mockRows: vi.fn() }));

vi.mock('next-auth/next', () => ({ getServerSession: mockSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/affiliate-reports', () => ({ getCommissionReportRows: mockRows }));

import { GET } from '../route';

function get(query: string): NextRequest {
  return new NextRequest(`http://localhost/api/admin/affiliates/report${query}`);
}

describe('GET /api/admin/affiliates/report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession.mockResolvedValue({ user: { id: 'a', role: 'admin' } });
  });

  it('rejects anonymous and non-admin users', async () => {
    mockSession.mockResolvedValue(null);
    expect((await GET(get('?period=2026-09'))).status).toBe(401);
    mockSession.mockResolvedValue({ user: { id: 'u', role: 'user' } });
    expect((await GET(get('?period=2026-09'))).status).toBe(403);
  });

  it('requires a valid period', async () => {
    expect((await GET(get(''))).status).toBe(400);
  });

  it('returns a CSV attachment', async () => {
    mockRows.mockResolvedValue([
      { affiliateName: 'Lucía', invoiceId: 'in_1', period: '2026-09', netAmountCents: 4131, commissionCents: 413, clawbackCents: 0 },
    ]);
    const res = await GET(get('?period=2026-09'));
    expect(res.headers.get('Content-Type')).toContain('text/csv');
    expect(res.headers.get('Content-Disposition')).toContain('comisiones-afiliados-2026-09.csv');
    expect(await res.text()).toContain('Lucía,in_1,2026-09,41.31,4.13,0.00,4.13');
  });

  it('returns 500 on errors', async () => {
    mockRows.mockResolvedValue(null);
    expect((await GET(get('?period=2026-09'))).status).toBe(500);
  });
});
