import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockUpdate, mockTrack } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockUpdate: vi.fn(),
  mockTrack: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/focus-sessions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/focus-sessions')>();
  return { ...actual, updateFocusSession: mockUpdate };
});

import { PATCH } from '../route';

const USER = '550e8400-e29b-41d4-a716-446655440000';
const ID = '770e8400-e29b-41d4-a716-446655440000';
const view = { id: ID, status: 'paused' };

function patch(body: unknown, id: string = ID): Promise<Response> {
  const req = new NextRequest(`http://localhost/api/focus/sessions/${id}`, {
    method: 'PATCH',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return PATCH(req, { params: Promise.resolve({ id }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetServerSession.mockResolvedValue({ user: { id: USER } });
});

describe('PATCH /api/focus/sessions/[id]', () => {
  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await patch({ action: 'pause' })).status).toBe(401);
  });

  it('returns 400 for a bad id, malformed JSON or invalid action', async () => {
    expect((await patch({ action: 'pause' }, 'not-a-uuid')).status).toBe(400);
    expect((await patch('{nope')).status).toBe(400);
    expect((await patch({ action: 'finish', validMinutes: 90 })).status).toBe(400);
    expect((await patch({ action: 'explode' })).status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('applies the action as the session user', async () => {
    mockUpdate.mockResolvedValue({ ok: true, value: view });
    const res = await patch({ action: 'finish', note: '  Dos capítulos  ' });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.session).toEqual(view);
    expect(typeof json.serverNow).toBe('string');
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
      userId: USER,
      sessionId: ID,
      input: { action: 'finish', note: 'Dos capítulos' },
    }));
  });

  it('tracks focus_session_finished with kind and valid minutes only on finish', async () => {
    mockUpdate.mockResolvedValue({ ok: true, value: { id: ID, status: 'finished', kind: 'lectura', validMinutes: 25 } });
    await patch({ action: 'finish' });
    expect(mockTrack).toHaveBeenCalledWith(USER, 'focus_session_finished', { kind: 'lectura', minutes: 25 });

    mockTrack.mockClear();
    mockUpdate.mockResolvedValue({ ok: true, value: view });
    await patch({ action: 'pause' });
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it('does not track a finish that fails', async () => {
    mockUpdate.mockResolvedValue({ ok: false, code: 'conflict' });
    await patch({ action: 'finish' });
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it.each([
    ['not_found', 404],
    ['forbidden', 403],
    ['conflict', 409],
    ['db_error', 500],
  ] as const)('maps %s to %i', async (code, status) => {
    mockUpdate.mockResolvedValue({ ok: false, code });
    expect((await patch({ action: 'pause' })).status).toBe(status);
  });
});
