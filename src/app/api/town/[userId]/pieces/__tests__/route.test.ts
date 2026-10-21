import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  checkVisitAccess: vi.fn(),
  getTownView: vi.fn(),
  listDistrictPieces: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ checkVisitAccess: mocks.checkVisitAccess, getTownView: mocks.getTownView }));
vi.mock('@/lib/town-pieces-store', () => ({ listDistrictPieces: mocks.listDistrictPieces }));

import { DEFAULT_TOWN_SETTINGS } from '@/lib/town';
import { GET } from '../route';
import { OTHER_ID, USER_ID, jsonRequest, params, sampleTown, session } from '../../../__tests__/route-test-utils';

const visit = (userId: string, query = '') => GET(jsonRequest(`/api/town/${userId}/pieces${query}`, 'GET'), params({ userId }));
const VISITOR_DISTRICTS = [{ kind: 'lectura', lock: null, total: 1, older: 0, pieces: [{ id: 'p1', kind: 'lectura', size: 'M', status: 'finished', date: '2026-10-20T09:00:00Z' }] }];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.checkVisitAccess.mockResolvedValue({ ok: true, ownerName: 'Ana', settings: DEFAULT_TOWN_SETTINGS });
  mocks.getTownView.mockResolvedValue(sampleTown());
  mocks.listDistrictPieces.mockResolvedValue(VISITOR_DISTRICTS);
});

describe('GET /api/town/[userId]/pieces', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await visit(OTHER_ID)).status).toBe(401);
  });

  it('returns 400 for a non-uuid id or an unknown district', async () => {
    expect((await visit('nope')).status).toBe(400);
    expect((await visit(OTHER_ID, '?district=x')).status).toBe(400);
    expect(mocks.checkVisitAccess).not.toHaveBeenCalled();
  });

  it('applies the same access rules as the visit and reads nothing on denial', async () => {
    for (const [reason, status] of [['self', 400], ['not_found', 404], ['not_mutual', 403], ['closed', 403]] as const) {
      mocks.checkVisitAccess.mockResolvedValueOnce({ ok: false, reason });
      expect((await visit(OTHER_ID)).status).toBe(status);
    }
    expect(mocks.checkVisitAccess).toHaveBeenCalledWith(USER_ID, OTHER_ID);
    expect(mocks.listDistrictPieces).not.toHaveBeenCalled();
  });

  it('returns the owner’s pieces for a visitor, never the viewer’s own', async () => {
    const res = await visit(OTHER_ID, '?district=lectura');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ districts: VISITOR_DISTRICTS });
    expect(mocks.getTownView).toHaveBeenCalledWith(OTHER_ID, expect.any(Date), DEFAULT_TOWN_SETTINGS);
    expect(mocks.listDistrictPieces).toHaveBeenCalledWith({ ownerId: OTHER_ID, town: sampleTown(), district: 'lectura', audience: 'visitor' });
  });

  it('returns 500 without leaking details', async () => {
    mocks.getTownView.mockRejectedValue(new Error('secret'));
    const res = await visit(OTHER_ID);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});
