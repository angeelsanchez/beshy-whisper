import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getOwnedFrog: vi.fn(),
  updateFrog: vi.fn(),
  deleteFrog: vi.fn(),
  getFrogWithSteps: vi.fn(),
  track: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: vi.fn() }));
vi.mock('@/lib/product-events', () => ({ track: mocks.track }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/frogs-store', () => ({
  getOwnedFrog: mocks.getOwnedFrog,
  updateFrog: mocks.updateFrog,
  deleteFrog: mocks.deleteFrog,
  getFrogWithSteps: mocks.getFrogWithSteps,
}));

import { DELETE, PATCH } from '../route';
import { FROG_ID, USER_ID, frog, frogRow, jsonRequest, session } from '@/app/api/frogs/__tests__/route-test-utils';

const params = (frogId: string = FROG_ID) => ({ params: Promise.resolve({ frogId }) });
const patch = (body: unknown, frogId?: string) => PATCH(jsonRequest(`/api/frogs/${FROG_ID}`, 'PATCH', body), params(frogId));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.getOwnedFrog.mockResolvedValue(frogRow);
  mocks.updateFrog.mockImplementation(async (_u: string, _f: string, p: Record<string, unknown>) => ({ ...frogRow, ...p }));
  mocks.getFrogWithSteps.mockResolvedValue(frog);
});

describe('PATCH /api/frogs/[frogId]', () => {
  it('requires a session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await patch({ action: 'done' })).status).toBe(401);
  });

  it('validates params and body', async () => {
    expect((await patch({ action: 'done' }, 'not-a-uuid')).status).toBe(400);
    expect((await patch({})).status).toBe(400);
  });

  it('returns 404 for frogs of other users (IDOR)', async () => {
    mocks.getOwnedFrog.mockResolvedValue(null);
    expect((await patch({ action: 'done' })).status).toBe(404);
    expect(mocks.getOwnedFrog).toHaveBeenCalledWith(USER_ID, FROG_ID);
    expect(mocks.updateFrog).not.toHaveBeenCalled();
  });

  it('marks the first step done', async () => {
    const response = await patch({ action: 'first_step_done' });
    expect(response.status).toBe(200);
    expect(mocks.updateFrog).toHaveBeenCalledWith(USER_ID, FROG_ID, expect.objectContaining({ status: 'first_step', first_step_done_at: expect.any(String) }));
  });

  it('tracks frog_first_step and frog_eaten after the update succeeds', async () => {
    await patch({ action: 'first_step_done' });
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'frog_first_step', { barrier: null });
    await patch({ action: 'done' });
    expect(mocks.track).toHaveBeenLastCalledWith(USER_ID, 'frog_eaten', { barrier: null });
    expect(mocks.track).toHaveBeenCalledTimes(2);
  });

  it('does not track edits, undo/reopen or failed updates', async () => {
    await patch({ title: 'Nuevo' });
    mocks.getOwnedFrog.mockResolvedValue({ ...frogRow, status: 'first_step' });
    await patch({ action: 'undo_first_step' });
    mocks.updateFrog.mockRejectedValue(new Error('x'));
    await patch({ action: 'done' });
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('rejects actions that do not apply', async () => {
    expect((await patch({ action: 'reopen' })).status).toBe(409);
  });

  it('accepts the feeling only for a done frog, in the same request as done', async () => {
    expect((await patch({ feeling: 'Bien' })).status).toBe(409);
    expect((await patch({ action: 'done', feeling: 'Ligero' })).status).toBe(200);
    expect(mocks.updateFrog).toHaveBeenLastCalledWith(USER_ID, FROG_ID, expect.objectContaining({ status: 'done', feeling: 'Ligero' }));
    mocks.getOwnedFrog.mockResolvedValue({ ...frogRow, status: 'done' });
    await patch({ feeling: '' });
    expect(mocks.updateFrog).toHaveBeenLastCalledWith(USER_ID, FROG_ID, { feeling: null });
  });

  it('edits title, first step and barrier', async () => {
    await patch({ title: 'Nuevo', firstStep: 'Otro', barrier: 'aburrido' });
    expect(mocks.updateFrog).toHaveBeenCalledWith(USER_ID, FROG_ID, { title: 'Nuevo', first_step: 'Otro', barrier: 'aburrido' });
  });

  it('returns 500 on store errors', async () => {
    mocks.updateFrog.mockRejectedValue(new Error('x'));
    expect((await patch({ title: 'N' })).status).toBe(500);
  });
});

describe('DELETE /api/frogs/[frogId]', () => {
  const del = (frogId?: string) => DELETE(jsonRequest(`/api/frogs/${FROG_ID}`, 'DELETE'), params(frogId));

  it('requires a session and a valid id', async () => {
    expect((await del('bad')).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await del()).status).toBe(401);
  });

  it('returns 404 when not owned and deletes when owned', async () => {
    mocks.getOwnedFrog.mockResolvedValueOnce(null);
    expect((await del()).status).toBe(404);
    expect((await del()).status).toBe(200);
    expect(mocks.deleteFrog).toHaveBeenCalledWith(USER_ID, FROG_ID);
  });

  it('returns 500 on store errors', async () => {
    mocks.deleteFrog.mockRejectedValue(new Error('x'));
    expect((await del()).status).toBe(500);
  });
});
