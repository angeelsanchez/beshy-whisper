import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  requireMinPlan: vi.fn(),
  getOwnedFrog: vi.fn(),
  addFrogSteps: vi.fn(),
  getFrogWithSteps: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/frogs-store', () => ({
  getOwnedFrog: mocks.getOwnedFrog,
  addFrogSteps: mocks.addFrogSteps,
  getFrogWithSteps: mocks.getFrogWithSteps,
}));

import { POST } from '../route';
import { FROG_ID, STEP_ID, USER_ID, frog, frogRow, jsonRequest, session } from '@/app/api/frogs/__tests__/route-test-utils';

const post = (body: unknown, frogId: string = FROG_ID) =>
  POST(jsonRequest(`/api/frogs/${frogId}/steps`, 'POST', body), { params: Promise.resolve({ frogId }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
  mocks.getOwnedFrog.mockResolvedValue(frogRow);
  mocks.addFrogSteps.mockResolvedValue([]);
  mocks.getFrogWithSteps.mockResolvedValue(frog);
});

describe('POST /api/frogs/[frogId]/steps', () => {
  it('requires a session and valid input', async () => {
    expect((await post({ texts: ['x'] }, 'bad')).status).toBe(400);
    expect((await post({ texts: [] })).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await post({ texts: ['x'] })).status).toBe(401);
  });

  it('is Plus-only (server-enforced)', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    const response = await post({ texts: ['x'] });
    expect(response.status).toBe(403);
    expect((await response.json()).upgradeRequired).toBe(true);
    expect(mocks.addFrogSteps).not.toHaveBeenCalled();
  });

  it('returns 404 for frogs of other users', async () => {
    mocks.getOwnedFrog.mockResolvedValue(null);
    expect((await post({ texts: ['x'] })).status).toBe(404);
  });

  it('adds steps and returns the updated frog', async () => {
    const response = await post({ parentId: STEP_ID, texts: ['uno', 'dos'] });
    expect(response.status).toBe(201);
    expect(mocks.addFrogSteps).toHaveBeenCalledWith({ userId: USER_ID, frogId: FROG_ID, parentId: STEP_ID, texts: ['uno', 'dos'] });
  });

  it('maps tree errors to status codes', async () => {
    mocks.addFrogSteps.mockResolvedValueOnce('parent_not_found');
    expect((await post({ texts: ['x'] })).status).toBe(404);
    mocks.addFrogSteps.mockResolvedValueOnce('too_deep');
    expect((await post({ texts: ['x'] })).status).toBe(400);
    mocks.addFrogSteps.mockResolvedValueOnce('too_many');
    expect((await post({ texts: ['x'] })).status).toBe(400);
  });

  it('returns 500 on store errors', async () => {
    mocks.addFrogSteps.mockRejectedValue(new Error('x'));
    expect((await post({ texts: ['x'] })).status).toBe(500);
  });
});
