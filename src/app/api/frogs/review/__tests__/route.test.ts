import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({ getServerSession: vi.fn(), requireMinPlan: vi.fn(), listFrogsInRange: vi.fn() }));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-25' }));
vi.mock('@/lib/frogs-store', () => ({ listFrogsInRange: mocks.listFrogsInRange }));

import { GET } from '../route';
import { USER_ID, frogRow, session } from '@/app/api/frogs/__tests__/route-test-utils';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
});

describe('GET /api/frogs/review', () => {
  it('requires a session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('is Pro-only', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await GET()).status).toBe(403);
    expect(mocks.requireMinPlan).toHaveBeenCalledWith(USER_ID, 'pro');
  });

  it('reviews the current Monday–Sunday week', async () => {
    mocks.listFrogsInRange.mockResolvedValue([{ ...frogRow, frog_date: '2026-10-21', status: 'done' }]);
    const body = await (await GET()).json();
    expect(mocks.listFrogsInRange).toHaveBeenCalledWith(USER_ID, '2026-10-19', '2026-10-25');
    expect(body.isSunday).toBe(true);
    expect(body.review).toMatchObject({ named: 1, eaten: 1 });
  });

  it('returns 500 on store errors', async () => {
    mocks.listFrogsInRange.mockRejectedValue(new Error('x'));
    expect((await GET()).status).toBe(500);
  });
});
