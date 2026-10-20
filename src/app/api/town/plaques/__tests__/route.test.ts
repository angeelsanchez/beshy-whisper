import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  listPlaques: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ listPlaques: mocks.listPlaques }));

import { GET } from '../route';
import { USER_ID, jsonRequest, session } from '../../__tests__/route-test-utils';

const get = (query: string) => GET(jsonRequest(`/api/town/plaques${query}`, 'GET'));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
});

describe('GET /api/town/plaques', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await get('?kind=lectura')).status).toBe(401);
  });

  it('returns 400 for a missing or unknown kind', async () => {
    expect((await get('')).status).toBe(400);
    expect((await get('?kind=magia')).status).toBe(400);
  });

  it('lists only the caller’s plaques (ignores any user param)', async () => {
    mocks.listPlaques.mockResolvedValue([{ id: 's1', note: 'Capítulo 3', minutes: 25, date: '2026-10-20T10:00:00Z' }]);
    const res = await get('?kind=lectura&userId=someone-else');
    expect(res.status).toBe(200);
    expect(mocks.listPlaques).toHaveBeenCalledWith(USER_ID, 'lectura');
    expect((await res.json()).plaques).toHaveLength(1);
  });

  it('returns 500 on store errors', async () => {
    mocks.listPlaques.mockRejectedValue(new Error('x'));
    expect((await get('?kind=lectura')).status).toBe(500);
  });
});
