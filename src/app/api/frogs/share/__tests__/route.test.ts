import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  requireMinPlan: vi.fn(),
  getShareOverview: vi.fn(),
  inviteToShare: vi.fn(),
  updateMyShare: vi.fn(),
  endMyShare: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/frog-share', () => ({
  getShareOverview: mocks.getShareOverview,
  inviteToShare: mocks.inviteToShare,
  updateMyShare: mocks.updateMyShare,
  endMyShare: mocks.endMyShare,
}));

import { DELETE, GET, PATCH, POST } from '../route';
import { PARTNER_ID, USER_ID, jsonRequest, session } from '@/app/api/frogs/__tests__/route-test-utils';

const view = { id: 's1', role: 'owner', status: 'pending' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
});

describe('auth on every method', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await POST(jsonRequest('/x', 'POST', { partnerId: PARTNER_ID }))).status).toBe(401);
    expect((await PATCH(jsonRequest('/x', 'PATCH', { action: 'accept' }))).status).toBe(401);
    expect((await DELETE()).status).toBe(401);
  });
});

describe('GET /api/frogs/share', () => {
  it('returns the overview with the invite capability', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    mocks.getShareOverview.mockResolvedValue({ share: null, candidates: [] });
    expect(await (await GET()).json()).toEqual({ share: null, candidates: [], canInvite: false });
    expect(mocks.getShareOverview).toHaveBeenCalledWith(USER_ID, false);
  });

  it('returns 500 on errors', async () => {
    mocks.getShareOverview.mockRejectedValue(new Error('x'));
    expect((await GET()).status).toBe(500);
  });
});

describe('POST /api/frogs/share', () => {
  const post = () => POST(jsonRequest('/x', 'POST', { partnerId: PARTNER_ID }));

  it('validates input', async () => {
    expect((await POST(jsonRequest('/x', 'POST', { partnerId: 'x' }))).status).toBe(400);
  });

  it('is Pro-only', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await post()).status).toBe(403);
    expect(mocks.inviteToShare).not.toHaveBeenCalled();
  });

  it('maps invite outcomes', async () => {
    mocks.inviteToShare.mockResolvedValueOnce('not_partner');
    expect((await post()).status).toBe(403);
    mocks.inviteToShare.mockResolvedValueOnce('already_shared');
    expect((await post()).status).toBe(409);
    mocks.inviteToShare.mockResolvedValueOnce(view);
    expect((await post()).status).toBe(201);
    expect(mocks.inviteToShare).toHaveBeenCalledWith(USER_ID, PARTNER_ID);
  });

  it('returns 500 on errors', async () => {
    mocks.inviteToShare.mockRejectedValue(new Error('x'));
    expect((await post()).status).toBe(500);
  });
});

describe('PATCH /api/frogs/share', () => {
  const patch = (body: unknown) => PATCH(jsonRequest('/x', 'PATCH', body));

  it('validates and maps outcomes', async () => {
    expect((await patch({})).status).toBe(400);
    mocks.updateMyShare.mockResolvedValueOnce('not_found');
    expect((await patch({ action: 'accept' })).status).toBe(404);
    mocks.updateMyShare.mockResolvedValueOnce('forbidden');
    expect((await patch({ action: 'accept' })).status).toBe(403);
    mocks.updateMyShare.mockResolvedValueOnce(view);
    expect((await patch({ sharesContent: true })).status).toBe(200);
  });

  it('returns 500 on errors', async () => {
    mocks.updateMyShare.mockRejectedValue(new Error('x'));
    expect((await patch({ action: 'accept' })).status).toBe(500);
  });
});

describe('DELETE /api/frogs/share', () => {
  it('ends the share or returns 404', async () => {
    mocks.endMyShare.mockResolvedValueOnce(false);
    expect((await DELETE()).status).toBe(404);
    mocks.endMyShare.mockResolvedValueOnce(true);
    expect((await DELETE()).status).toBe(200);
    mocks.endMyShare.mockRejectedValueOnce(new Error('x'));
    expect((await DELETE()).status).toBe(500);
  });
});
