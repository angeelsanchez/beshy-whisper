import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getActivePlan: vi.fn(),
  track: vi.fn(),
  getTownSettings: vi.fn(),
  saveTownSettings: vi.fn(),
  getTownView: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/entitlements', () => ({ getActivePlan: mocks.getActivePlan }));
vi.mock('@/lib/product-events', () => ({ track: mocks.track }));
vi.mock('@/lib/town-store', () => ({
  getTownSettings: mocks.getTownSettings,
  saveTownSettings: mocks.saveTownSettings,
  getTownView: mocks.getTownView,
}));

import { DEFAULT_TOWN_SETTINGS } from '@/lib/town';
import { PATCH } from '../route';
import { USER_ID, jsonRequest, sampleTown, session } from '../../__tests__/route-test-utils';

const patch = (body: unknown) => PATCH(jsonRequest('/api/town/settings', 'PATCH', body));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.getActivePlan.mockResolvedValue('free');
  mocks.getTownSettings.mockResolvedValue(DEFAULT_TOWN_SETTINGS);
  mocks.saveTownSettings.mockImplementation((_id: string, update: Record<string, unknown>) => Promise.resolve({ ...DEFAULT_TOWN_SETTINGS, ...update }));
  mocks.getTownView.mockResolvedValue(sampleTown());
});

describe('PATCH /api/town/settings', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await patch({ paperMode: true })).status).toBe(401);
  });

  it('returns 400 for invalid, empty, unknown or malformed bodies', async () => {
    expect((await patch({})).status).toBe(400);
    expect((await patch({ paperMode: 'yes' })).status).toBe(400);
    expect((await patch({ userId: 'someone' })).status).toBe(400);
    expect((await patch('{bad')).status).toBe(400);
    expect(mocks.saveTownSettings).not.toHaveBeenCalled();
  });

  it('saves own settings and returns the refreshed town', async () => {
    const res = await patch({ paperMode: true, restWeekday: 0 });
    expect(res.status).toBe(200);
    expect(mocks.saveTownSettings).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ paperMode: true, restWeekday: 0 }), expect.any(Date));
    expect(mocks.getTownView).toHaveBeenCalledWith(USER_ID, expect.any(Date), expect.objectContaining({ paperMode: true }));
    expect((await res.json()).town).toBeDefined();
  });

  it('returns 403 upgradeRequired and tracks the paywall for Pro-only fields', async () => {
    const res = await patch({ name: 'Villatinta' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Poner nombre a tu pueblo está en Pro.', upgradeRequired: true });
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'paywall_viewed', { feature: 'town_name' });
    mocks.getActivePlan.mockResolvedValue('plus');
    expect((await patch({ layout: { faro: 8 } })).status).toBe(403);
    expect(mocks.track).toHaveBeenLastCalledWith(USER_ID, 'paywall_viewed', { feature: 'town_layout' });
    expect(mocks.saveTownSettings).not.toHaveBeenCalled();
  });

  it('lets Pro name the town and place buildings', async () => {
    mocks.getActivePlan.mockResolvedValue('pro');
    expect((await patch({ name: 'Villatinta', layout: { faro: 8 } })).status).toBe(200);
  });

  it('returns 409 while the Base district cooldown runs', async () => {
    mocks.getTownSettings.mockResolvedValue({ ...DEFAULT_TOWN_SETTINGS, baseDistrict: 'lectura', baseDistrictChangedAt: new Date().toISOString() });
    const res = await patch({ baseDistrict: 'estudio' });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toMatch(/^Podrás cambiar de barrio a partir del /);
    expect(body.availableAt).toBeDefined();
  });

  it('returns 500 without leaking details', async () => {
    mocks.saveTownSettings.mockRejectedValue(new Error('secret'));
    const res = await patch({ paperMode: false });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});
