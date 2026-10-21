import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getTownView: vi.fn(),
  listDistrictPieces: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ getTownView: mocks.getTownView }));
vi.mock('@/lib/town-pieces-store', () => ({ listDistrictPieces: mocks.listDistrictPieces }));

import { GET } from '../route';
import { USER_ID, jsonRequest, sampleTown, session } from '../../__tests__/route-test-utils';

const DISTRICTS = [{ kind: 'lectura', lock: null, total: 1, older: 0, pieces: [{ id: 'p1', kind: 'lectura', size: 'M', status: 'finished', date: '2026-10-20T09:00:00Z', minutes: 25, hasNote: true }] }];
const get = (query = '') => GET(jsonRequest(`/api/town/pieces${query}`, 'GET'));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.getTownView.mockResolvedValue(sampleTown());
  mocks.listDistrictPieces.mockResolvedValue(DISTRICTS);
});

describe('GET /api/town/pieces', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(mocks.listDistrictPieces).not.toHaveBeenCalled();
  });

  it('returns 400 for an unknown district', async () => {
    const res = await get('?district=biblioteca');
    expect(res.status).toBe(400);
    expect((await res.json()).details.district).toBeDefined();
    expect(mocks.getTownView).not.toHaveBeenCalled();
  });

  it('returns the caller’s own pieces, derived from their own town', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ districts: DISTRICTS });
    expect(mocks.getTownView).toHaveBeenCalledWith(USER_ID, expect.any(Date));
    expect(mocks.listDistrictPieces).toHaveBeenCalledWith({ ownerId: USER_ID, town: sampleTown(), district: undefined, audience: 'owner' });
  });

  it('filters by district', async () => {
    await get('?district=estudio');
    expect(mocks.listDistrictPieces).toHaveBeenCalledWith(expect.objectContaining({ district: 'estudio', audience: 'owner' }));
  });

  it('returns 500 without leaking details', async () => {
    mocks.listDistrictPieces.mockRejectedValue(new Error('secret db detail'));
    const res = await get();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});
