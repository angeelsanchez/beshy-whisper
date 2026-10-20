import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  checkVisitAccess: vi.fn(),
  getTownView: vi.fn(),
  hasNoteToday: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-21' }));
vi.mock('@/lib/town-store', () => ({
  checkVisitAccess: mocks.checkVisitAccess,
  getTownView: mocks.getTownView,
  hasNoteToday: mocks.hasNoteToday,
}));

import { DEFAULT_TOWN_SETTINGS } from '@/lib/town';
import { GET } from '../route';
import { OTHER_ID, USER_ID, jsonRequest, params, sampleTown, session } from '../../__tests__/route-test-utils';

const visit = (userId: string) => GET(jsonRequest(`/api/town/${userId}`, 'GET'), params({ userId }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.checkVisitAccess.mockResolvedValue({ ok: true, ownerAlias: 'ana', settings: DEFAULT_TOWN_SETTINGS });
  mocks.getTownView.mockResolvedValue(sampleTown());
  mocks.hasNoteToday.mockResolvedValue(false);
});

describe('GET /api/town/[userId]', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await visit(OTHER_ID)).status).toBe(401);
  });

  it('returns 400 for a non-uuid id', async () => {
    expect((await visit('not-a-uuid')).status).toBe(400);
    expect(mocks.checkVisitAccess).not.toHaveBeenCalled();
  });

  it('maps denials: self 400, blocked/missing 404, not mutual 403, closed 403', async () => {
    for (const [reason, status] of [['self', 400], ['not_found', 404], ['not_mutual', 403], ['closed', 403]] as const) {
      mocks.checkVisitAccess.mockResolvedValueOnce({ ok: false, reason });
      expect((await visit(OTHER_ID)).status).toBe(status);
    }
    expect(mocks.checkVisitAccess).toHaveBeenCalledWith(USER_ID, OTHER_ID);
    expect(mocks.getTownView).not.toHaveBeenCalled();
  });

  it('returns a read-only visitor town without minutes or plan', async () => {
    mocks.hasNoteToday.mockResolvedValue(true);
    const res = await visit(OTHER_ID);
    expect(res.status).toBe(200);
    const { town } = await res.json();
    expect(town).toMatchObject({ ownerId: OTHER_ID, ownerAlias: 'ana', noteLeftToday: true });
    expect(town.plan).toBeUndefined();
    expect(town.totals).toBeUndefined();
    expect(town.districts).toBeUndefined();
    expect(mocks.getTownView).toHaveBeenCalledWith(OTHER_ID, expect.any(Date), DEFAULT_TOWN_SETTINGS);
    expect(mocks.hasNoteToday).toHaveBeenCalledWith(OTHER_ID, USER_ID, '2026-10-21');
  });

  it('returns 500 on store errors', async () => {
    mocks.checkVisitAccess.mockRejectedValue(new Error('x'));
    expect((await visit(OTHER_ID)).status).toBe(500);
  });
});
