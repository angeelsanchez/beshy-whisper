import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  requireMinPlan: vi.fn(),
  getOwnedFrog: vi.fn(),
  updateFrogStep: vi.fn(),
  deleteFrogStep: vi.fn(),
  getFrogWithSteps: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/frogs-store', () => ({
  getOwnedFrog: mocks.getOwnedFrog,
  updateFrogStep: mocks.updateFrogStep,
  deleteFrogStep: mocks.deleteFrogStep,
  getFrogWithSteps: mocks.getFrogWithSteps,
}));

import { DELETE, PATCH } from '../route';
import { FROG_ID, STEP_ID, USER_ID, frog, frogRow, jsonRequest, session } from '@/app/api/frogs/__tests__/route-test-utils';

const params = (stepId: string = STEP_ID) => ({ params: Promise.resolve({ frogId: FROG_ID, stepId }) });
const patch = (body: unknown, stepId?: string) => PATCH(jsonRequest('/api/frogs/x/steps/y', 'PATCH', body), params(stepId));
const del = (stepId?: string) => DELETE(jsonRequest('/api/frogs/x/steps/y', 'DELETE'), params(stepId));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
  mocks.getOwnedFrog.mockResolvedValue(frogRow);
  mocks.updateFrogStep.mockResolvedValue({ id: STEP_ID });
  mocks.deleteFrogStep.mockResolvedValue(true);
  mocks.getFrogWithSteps.mockResolvedValue(frog);
});

describe('PATCH step', () => {
  it('requires session and valid input', async () => {
    expect((await patch({ done: true }, 'bad')).status).toBe(400);
    expect((await patch({})).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await patch({ done: true })).status).toBe(401);
  });

  it('lets anyone check an existing step but gates text edits behind Plus', async () => {
    expect((await patch({ text: 'plus edita' })).status).toBe(200);
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await patch({ done: true })).status).toBe(200);
    expect((await patch({ text: 'nuevo' })).status).toBe(403);
  });

  it('enforces ownership of frog and step', async () => {
    mocks.getOwnedFrog.mockResolvedValueOnce(null);
    expect((await patch({ done: true })).status).toBe(404);
    mocks.updateFrogStep.mockResolvedValueOnce(null);
    expect((await patch({ done: true })).status).toBe(404);
    expect(mocks.updateFrogStep).toHaveBeenCalledWith({ userId: USER_ID, frogId: FROG_ID, stepId: STEP_ID, done: true });
  });

  it('returns 500 on store errors', async () => {
    mocks.updateFrogStep.mockRejectedValue(new Error('x'));
    expect((await patch({ done: true })).status).toBe(500);
  });
});

describe('DELETE step', () => {
  it('requires session and valid ids', async () => {
    expect((await del('bad')).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await del()).status).toBe(401);
  });

  it('deletes owned steps without plan checks', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await del()).status).toBe(200);
    expect(mocks.deleteFrogStep).toHaveBeenCalledWith(USER_ID, FROG_ID, STEP_ID);
  });

  it('returns 404 when frog or step is not owned', async () => {
    mocks.getOwnedFrog.mockResolvedValueOnce(null);
    expect((await del()).status).toBe(404);
    mocks.deleteFrogStep.mockResolvedValueOnce(false);
    expect((await del()).status).toBe(404);
  });

  it('returns 500 on store errors', async () => {
    mocks.deleteFrogStep.mockRejectedValue(new Error('x'));
    expect((await del()).status).toBe(500);
  });
});
