import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  deleteOwnerNote: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ deleteOwnerNote: mocks.deleteOwnerNote }));

import { DELETE } from '../route';
import { NOTE_ID, USER_ID, jsonRequest, params, session } from '../../../__tests__/route-test-utils';

const del = (noteId: string) => DELETE(jsonRequest(`/api/town/notes/${noteId}`, 'DELETE'), params({ noteId }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
});

describe('DELETE /api/town/notes/[noteId]', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await del(NOTE_ID)).status).toBe(401);
  });

  it('returns 400 for a non-uuid id', async () => {
    expect((await del('abc')).status).toBe(400);
    expect(mocks.deleteOwnerNote).not.toHaveBeenCalled();
  });

  it('returns 404 / 403 when the note is missing or in someone else’s mailbox (IDOR)', async () => {
    mocks.deleteOwnerNote.mockResolvedValueOnce('not_found').mockResolvedValueOnce('forbidden');
    expect((await del(NOTE_ID)).status).toBe(404);
    expect((await del(NOTE_ID)).status).toBe(403);
    expect(mocks.deleteOwnerNote).toHaveBeenCalledWith(USER_ID, NOTE_ID);
  });

  it('deletes own notes', async () => {
    mocks.deleteOwnerNote.mockResolvedValue('deleted');
    const res = await del(NOTE_ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('returns 500 on store errors', async () => {
    mocks.deleteOwnerNote.mockRejectedValue(new Error('x'));
    expect((await del(NOTE_ID)).status).toBe(500);
  });
});
