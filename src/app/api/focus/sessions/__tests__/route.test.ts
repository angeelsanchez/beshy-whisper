import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockStart, mockHistory } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockStart: vi.fn(),
  mockHistory: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/focus-sessions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/focus-sessions')>();
  return { ...actual, startFocusSession: mockStart, getFocusHistory: mockHistory };
});

import { GET, POST } from '../route';

const USER = '550e8400-e29b-41d4-a716-446655440000';
const HABIT = '880e8400-e29b-41d4-a716-446655440000';
const session = { user: { id: USER } };
const view = { id: 'abc', status: 'running', plannedMinutes: 25 };

function post(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/focus/sessions', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetServerSession.mockResolvedValue(session);
});

describe('GET /api/focus/sessions', () => {
  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('returns the history for the session user', async () => {
    mockHistory.mockResolvedValue({ ok: true, value: { open: null, todayMinutes: 10 } });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ open: null, todayMinutes: 10 });
    expect(mockHistory).toHaveBeenCalledWith(USER, expect.any(Date));
  });

  it('returns 500 on db errors', async () => {
    mockHistory.mockResolvedValue({ ok: false, code: 'db_error' });
    expect((await GET()).status).toBe(500);
  });
});

describe('POST /api/focus/sessions', () => {
  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await POST(post({ kind: 'lectura', plannedMinutes: 25 }))).status).toBe(401);
  });

  it('returns 400 for malformed JSON and invalid input', async () => {
    expect((await POST(post('{nope'))).status).toBe(400);
    const res = await POST(post({ kind: 'lectura', plannedMinutes: 25, validMinutes: 500 }));
    expect(res.status).toBe(400);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('starts a session using the session user and server time', async () => {
    mockStart.mockResolvedValue({ ok: true, value: view });
    const res = await POST(post({ kind: 'estudio', plannedMinutes: null, habitId: HABIT }));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.session).toEqual(view);
    expect(typeof json.serverNow).toBe('string');
    expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ userId: USER, kind: 'estudio', plannedMinutes: null, habitId: HABIT }));
  });

  it('defaults habitId to null', async () => {
    mockStart.mockResolvedValue({ ok: true, value: view });
    await POST(post({ kind: 'lectura', plannedMinutes: 25 }));
    expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ habitId: null }));
  });

  it('returns 409 with the open session on conflict', async () => {
    mockStart.mockResolvedValue({ ok: false, code: 'conflict', open: view });
    const res = await POST(post({ kind: 'lectura', plannedMinutes: 25 }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Ya tienes una sesión de foco en curso', open: view });
  });

  it('returns 403 for someone else\'s habit and 400 for an invalid one', async () => {
    mockStart.mockResolvedValue({ ok: false, code: 'forbidden' });
    const forbidden = await POST(post({ kind: 'lectura', plannedMinutes: 25, habitId: HABIT }));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).open).toBeNull();
    mockStart.mockResolvedValue({ ok: false, code: 'invalid_habit' });
    expect((await POST(post({ kind: 'lectura', plannedMinutes: 25, habitId: HABIT }))).status).toBe(400);
  });
});
