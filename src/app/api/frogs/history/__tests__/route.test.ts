import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ getServerSession: vi.fn(), requireMinPlan: vi.fn(), listFrogHistory: vi.fn() }));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-20' }));
vi.mock('@/lib/frogs-store', () => ({ listFrogHistory: mocks.listFrogHistory }));

import { GET } from '../route';
import { USER_ID, frog, session } from '@/app/api/frogs/__tests__/route-test-utils';

const get = (query = '') => GET(new NextRequest(`http://localhost/api/frogs/history${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
  mocks.listFrogHistory.mockResolvedValue([]);
});

describe('GET /api/frogs/history', () => {
  it('requires a session and valid query', async () => {
    expect((await get('?before=ayer')).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  it('is Plus-only', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await get()).status).toBe(403);
    expect(mocks.listFrogHistory).not.toHaveBeenCalled();
  });

  it('defaults to before today and reports no next page when short', async () => {
    const body = await (await get()).json();
    expect(mocks.listFrogHistory).toHaveBeenCalledWith({ userId: USER_ID, before: '2026-10-20', limit: 20 });
    expect(body.nextBefore).toBeNull();
  });

  it('returns a cursor when the page is full', async () => {
    mocks.listFrogHistory.mockResolvedValue([frog, { ...frog, date: '2026-10-10' }]);
    const body = await (await get('?limit=2&before=2026-10-15')).json();
    expect(body.nextBefore).toBe('2026-10-10');
  });

  it('returns 500 on store errors', async () => {
    mocks.listFrogHistory.mockRejectedValue(new Error('x'));
    expect((await get()).status).toBe(500);
  });
});
