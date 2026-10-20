import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  listOwnerNotes: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ listOwnerNotes: mocks.listOwnerNotes }));

import { GET } from '../route';
import { USER_ID, session } from '../../__tests__/route-test-utils';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
});

describe('GET /api/town/notes', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('lists the caller’s own mailbox', async () => {
    mocks.listOwnerNotes.mockResolvedValue([{ id: 'n1', body: 'Hola', date: '2026-10-21', createdAt: 'x', author: { id: 'a', alias: 'ana' } }]);
    const res = await GET();
    expect(mocks.listOwnerNotes).toHaveBeenCalledWith(USER_ID);
    expect((await res.json()).notes).toHaveLength(1);
  });

  it('returns 500 on store errors', async () => {
    mocks.listOwnerNotes.mockRejectedValue(new Error('x'));
    expect((await GET()).status).toBe(500);
  });
});
