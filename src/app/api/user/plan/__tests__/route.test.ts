import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getPlanSummary: vi.fn(),
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/entitlements', () => ({ getPlanSummary: mocks.getPlanSummary }));

import { GET } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID } });
});

describe('GET /api/user/plan', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('returns the summary of the session user', async () => {
    const summary = { planCode: 'plus', status: 'active', hasStripeCustomer: true };
    mocks.getPlanSummary.mockResolvedValue(summary);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mocks.getPlanSummary).toHaveBeenCalledWith(USER_ID);
    expect(await res.json()).toEqual(summary);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 500 when the summary fails', async () => {
    mocks.getPlanSummary.mockRejectedValue(new Error('db'));
    expect((await GET()).status).toBe(500);
    mocks.getPlanSummary.mockRejectedValue('db');
    expect((await GET()).status).toBe(500);
  });
});
