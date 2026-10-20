import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getActivePlan: vi.fn(),
  requireMinPlan: vi.fn(),
  track: vi.fn(),
  getFrogsByDates: vi.fn(),
  createFrog: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ getActivePlan: mocks.getActivePlan, requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: mocks.track }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-20' }));
vi.mock('@/lib/frogs-store', () => ({ getFrogsByDates: mocks.getFrogsByDates, createFrog: mocks.createFrog }));

import { GET, POST } from '../route';
import { gateFeature, readJson, serverError } from '../frog-route-helpers';
import { USER_ID, frog, jsonRequest, session } from './route-test-utils';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.getActivePlan.mockResolvedValue('free');
});

describe('GET /api/frogs', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('returns today, tomorrow and plan features', async () => {
    mocks.getFrogsByDates.mockResolvedValue([frog, { ...frog, id: 'x', date: '2026-10-21' }]);
    const response = await GET();
    const body = await response.json();
    expect(mocks.getFrogsByDates).toHaveBeenCalledWith(USER_ID, ['2026-10-20', '2026-10-21']);
    expect(body.today.id).toBe(frog.id);
    expect(body.tomorrow.id).toBe('x');
    expect(body.features.branching).toBe(false);
  });

  it('returns nulls when there are no frogs', async () => {
    mocks.getFrogsByDates.mockResolvedValue([]);
    mocks.getActivePlan.mockResolvedValue('pro');
    const body = await (await GET()).json();
    expect(body).toMatchObject({ today: null, tomorrow: null, features: { share: true } });
  });

  it('returns 500 without leaking details', async () => {
    mocks.getFrogsByDates.mockRejectedValue(new Error('secret db detail'));
    const response = await GET();
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret');
  });
});

describe('POST /api/frogs', () => {
  const valid = { title: 'Llamar', firstStep: 'Busca el número' };

  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await POST(jsonRequest('/api/frogs', 'POST', valid))).status).toBe(401);
  });

  it('returns 400 on invalid or malformed body', async () => {
    expect((await POST(jsonRequest('/api/frogs', 'POST', { title: '' }))).status).toBe(400);
    expect((await POST(jsonRequest('/api/frogs', 'POST', '{bad'))).status).toBe(400);
  });

  it('creates today\'s frog for any plan (Base included)', async () => {
    mocks.createFrog.mockResolvedValue(frog);
    const response = await POST(jsonRequest('/api/frogs', 'POST', valid));
    expect(response.status).toBe(201);
    expect(mocks.createFrog).toHaveBeenCalledWith({ userId: USER_ID, date: '2026-10-20', title: 'Llamar', firstStep: 'Busca el número', barrier: null });
  });

  it('tracks frog_created only after a successful create', async () => {
    mocks.createFrog.mockResolvedValue(frog);
    await POST(jsonRequest('/api/frogs', 'POST', { ...valid, forDate: 'tomorrow', barrier: 'miedo' }));
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'frog_created', { barrier: 'miedo', forDate: 'tomorrow' });

    mocks.track.mockClear();
    mocks.createFrog.mockResolvedValue('exists');
    await POST(jsonRequest('/api/frogs', 'POST', valid));
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('creates tomorrow\'s frog with a barrier', async () => {
    mocks.createFrog.mockResolvedValue(frog);
    await POST(jsonRequest('/api/frogs', 'POST', { ...valid, forDate: 'tomorrow', barrier: 'miedo' }));
    expect(mocks.createFrog).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-10-21', barrier: 'miedo' }));
  });

  it('returns 409 when the day already has a frog (one per day)', async () => {
    mocks.createFrog.mockResolvedValue('exists');
    expect((await POST(jsonRequest('/api/frogs', 'POST', valid))).status).toBe(409);
  });

  it('returns 500 on store errors', async () => {
    mocks.createFrog.mockRejectedValue('fail');
    expect((await POST(jsonRequest('/api/frogs', 'POST', valid))).status).toBe(500);
  });
});

describe('frog route helpers', () => {
  it('gates features and tracks the paywall', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    const response = await gateFeature(USER_ID, 'share');
    expect(response?.status).toBe(403);
    expect(await response?.json()).toMatchObject({ upgradeRequired: true });
    expect(mocks.requireMinPlan).toHaveBeenCalledWith(USER_ID, 'pro');
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'paywall_viewed', { feature: 'frogs_share' });

    mocks.requireMinPlan.mockResolvedValue(true);
    expect(await gateFeature(USER_ID, 'branching')).toBeNull();
  });

  it('reads json safely and logs non-Error failures', async () => {
    expect(await readJson(jsonRequest('/x', 'POST', '{bad'))).toBeNull();
    expect(serverError('ctx', 'raw').status).toBe(500);
    expect(mocks.logger.error).toHaveBeenCalledWith('Error in ctx', { detail: 'raw' });
  });
});
