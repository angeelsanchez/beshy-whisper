import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  requireMinPlan: vi.fn(),
  getFrogSettings: vi.fn(),
  saveFrogSettings: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/frogs-store', () => ({ getFrogSettings: mocks.getFrogSettings, saveFrogSettings: mocks.saveFrogSettings }));

import { GET, PUT } from '../route';
import { USER_ID, jsonRequest, session } from '@/app/api/frogs/__tests__/route-test-utils';

const put = (body: unknown) => PUT(jsonRequest('/api/frogs/reminder', 'PUT', body));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
});

describe('GET /api/frogs/reminder', () => {
  it('requires a session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('returns defaults without settings and stored values otherwise', async () => {
    mocks.getFrogSettings.mockResolvedValueOnce(null);
    expect(await (await GET()).json()).toEqual({ enabled: false, time: '08:00' });
    mocks.getFrogSettings.mockResolvedValueOnce({ nudge_enabled: true, nudge_time: '07:15' });
    expect(await (await GET()).json()).toEqual({ enabled: true, time: '07:15' });
    mocks.getFrogSettings.mockResolvedValueOnce({ nudge_enabled: true, nudge_time: null });
    expect((await (await GET()).json()).time).toBe('08:00');
  });

  it('returns 500 on store errors', async () => {
    mocks.getFrogSettings.mockRejectedValue(new Error('x'));
    expect((await GET()).status).toBe(500);
  });
});

describe('PUT /api/frogs/reminder', () => {
  it('requires a session and a morning time', async () => {
    expect((await put({ enabled: true, time: '22:00' })).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await put({ enabled: true, time: '07:00' })).status).toBe(401);
  });

  it('gates enabling behind Plus but always allows disabling', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await put({ enabled: true, time: '07:00' })).status).toBe(403);
    expect((await put({ enabled: false, time: '07:00' })).status).toBe(200);
    expect(mocks.saveFrogSettings).toHaveBeenCalledWith(USER_ID, false, '07:00');
  });

  it('saves when allowed', async () => {
    expect(await (await put({ enabled: true, time: '07:00' })).json()).toEqual({ enabled: true, time: '07:00' });
  });

  it('returns 500 on store errors', async () => {
    mocks.saveFrogSettings.mockRejectedValue(new Error('x'));
    expect((await put({ enabled: false, time: '07:00' })).status).toBe(500);
  });
});
