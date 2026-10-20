import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  checkVisitAccess: vi.fn(),
  createVisitNote: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-21' }));
vi.mock('@/lib/town-store', () => ({ checkVisitAccess: mocks.checkVisitAccess, createVisitNote: mocks.createVisitNote }));

import { DEFAULT_TOWN_SETTINGS } from '@/lib/town';
import { POST } from '../route';
import { OTHER_ID, USER_ID, jsonRequest, params, session } from '../../../__tests__/route-test-utils';

const post = (userId: string, body: unknown) => POST(jsonRequest(`/api/town/${userId}/notes`, 'POST', body), params({ userId }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.checkVisitAccess.mockResolvedValue({ ok: true, ownerAlias: 'ana', settings: DEFAULT_TOWN_SETTINGS });
  mocks.createVisitNote.mockResolvedValue({ id: 'n1' });
});

describe('POST /api/town/[userId]/notes', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await post(OTHER_ID, { body: 'Hola' })).status).toBe(401);
  });

  it('returns 400 for bad ids, empty, long, multi-line or extra fields', async () => {
    expect((await post('x', { body: 'Hola' })).status).toBe(400);
    expect((await post(OTHER_ID, { body: '   ' })).status).toBe(400);
    expect((await post(OTHER_ID, { body: 'x'.repeat(141) })).status).toBe(400);
    expect((await post(OTHER_ID, { body: 'a\nb' })).status).toBe(400);
    expect((await post(OTHER_ID, { body: 'Hola', authorId: OTHER_ID })).status).toBe(400);
    expect((await post(OTHER_ID, '{bad')).status).toBe(400);
    expect(mocks.createVisitNote).not.toHaveBeenCalled();
  });

  it('applies the same visit rules (mutual follow, blocks, closed)', async () => {
    mocks.checkVisitAccess.mockResolvedValueOnce({ ok: false, reason: 'not_mutual' }).mockResolvedValueOnce({ ok: false, reason: 'not_found' });
    expect((await post(OTHER_ID, { body: 'Hola' })).status).toBe(403);
    expect((await post(OTHER_ID, { body: 'Hola' })).status).toBe(404);
    expect(mocks.createVisitNote).not.toHaveBeenCalled();
  });

  it('creates one note per day with the session user as author', async () => {
    const res = await post(OTHER_ID, { body: '  Qué bonita biblioteca  ' });
    expect(res.status).toBe(201);
    expect(mocks.createVisitNote).toHaveBeenCalledWith({ ownerId: OTHER_ID, authorId: USER_ID, body: 'Qué bonita biblioteca', date: '2026-10-21' });
    mocks.createVisitNote.mockResolvedValue('exists');
    expect((await post(OTHER_ID, { body: 'Otra' })).status).toBe(409);
  });

  it('returns 500 on store errors', async () => {
    mocks.createVisitNote.mockRejectedValue(new Error('x'));
    expect((await post(OTHER_ID, { body: 'Hola' })).status).toBe(500);
  });
});
