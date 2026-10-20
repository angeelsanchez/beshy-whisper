import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getActivePlan: vi.fn(),
  getOwnFinishedSession: vi.fn(),
  getTownInputs: vi.fn(),
  getTownSettings: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/entitlements', () => ({ getActivePlan: mocks.getActivePlan }));
vi.mock('@/lib/town-store', () => ({
  getOwnFinishedSession: mocks.getOwnFinishedSession,
  getTownInputs: mocks.getTownInputs,
  getTownSettings: mocks.getTownSettings,
}));

import { DEFAULT_TOWN_SETTINGS, EMPTY_TOWN_INPUTS } from '@/lib/town';
import { GET } from '../route';
import { SESSION_ID, USER_ID, jsonRequest, session } from '../../__tests__/route-test-utils';

const get = (query: string) => GET(jsonRequest(`/api/town/growth${query}`, 'GET'));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.getActivePlan.mockResolvedValue('pro');
  mocks.getTownSettings.mockResolvedValue(DEFAULT_TOWN_SETTINGS);
  mocks.getTownInputs.mockResolvedValue({ ...EMPTY_TOWN_INPUTS, minutesByKind: { ...EMPTY_TOWN_INPUTS.minutesByKind, estudio: 70 } });
});

describe('GET /api/town/growth', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await get(`?sessionId=${SESSION_ID}`)).status).toBe(401);
  });

  it('returns 400 for a missing or non-uuid session id', async () => {
    expect((await get('')).status).toBe(400);
    expect((await get('?sessionId=1;drop')).status).toBe(400);
  });

  it('returns 404 for sessions that are not the caller’s finished ones (IDOR)', async () => {
    mocks.getOwnFinishedSession.mockResolvedValue(null);
    expect((await get(`?sessionId=${SESSION_ID}`)).status).toBe(404);
    expect(mocks.getOwnFinishedSession).toHaveBeenCalledWith(USER_ID, SESSION_ID);
  });

  it('returns what grew', async () => {
    mocks.getOwnFinishedSession.mockResolvedValue({ kind: 'estudio', validMinutes: 25 });
    const res = await get(`?sessionId=${SESSION_ID}`);
    expect(res.status).toBe(200);
    expect((await res.json()).growth).toMatchObject({ visible: true, buildingId: 'escuela', leveledUp: true, levelAfter: 1 });
  });

  it('returns 500 on store errors', async () => {
    mocks.getOwnFinishedSession.mockRejectedValue(new Error('x'));
    expect((await get(`?sessionId=${SESSION_ID}`)).status).toBe(500);
  });
});
