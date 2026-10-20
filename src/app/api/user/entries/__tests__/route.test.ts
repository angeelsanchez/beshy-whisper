import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockFetchOwnEntries, mockGetStatsWindowDays } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockFetchOwnEntries: vi.fn(),
  mockGetStatsWindowDays: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/lib/own-entries', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/own-entries')>()),
  fetchOwnEntries: mockFetchOwnEntries,
}));
vi.mock('@/lib/entitlements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/entitlements')>()),
  getStatsWindowDays: mockGetStatsWindowDays,
}));

import { GET } from '../route';

const USER = '550e8400-e29b-41d4-a716-446655440000';
const OTHER = '550e8400-e29b-41d4-a716-446655440099';
const PRIVATE_ENTRY = {
  id: 'e1', mensaje: 'solo para mí', fecha: '2026-10-21T09:00:00Z', franja: 'DIA',
  is_private: true, mood: null, edited: false, objectives: [],
};

function makeRequest(params: Record<string, string> = {}): NextRequest {
  const url = new URL('http://localhost/api/user/entries');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return new NextRequest(url);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetServerSession.mockResolvedValue({ user: { id: USER } });
  mockFetchOwnEntries.mockResolvedValue({ ok: true, entries: [PRIVATE_ENTRY] });
  mockGetStatsWindowDays.mockResolvedValue(30);
});

describe('GET /api/user/entries', () => {
  it('returns 401 without a session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });

  it('returns 401 when the session has no user id', async () => {
    mockGetServerSession.mockResolvedValue({ user: {} });
    expect((await GET(makeRequest())).status).toBe(401);
  });

  it('returns the owner\'s entries, private ones included, never cached', async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await res.json()).toEqual({ entries: [PRIVATE_ENTRY], windowStart: null });
    expect(mockFetchOwnEntries).toHaveBeenCalledWith({
      userId: USER,
      query: { fields: 'list', limit: 1000 },
      windowStart: null,
    });
    expect(mockGetStatsWindowDays).not.toHaveBeenCalled();
  });

  it('ignores any attempt to read another user (unknown params are rejected)', async () => {
    const res = await GET(makeRequest({ userId: OTHER }));
    expect(res.status).toBe(400);
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });

  it('returns 400 with field errors on invalid input', async () => {
    const res = await GET(makeRequest({ fields: 'all', limit: '5000', from: 'ayer' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Datos inválidos');
    expect(Object.keys(body.details)).toEqual(expect.arrayContaining(['fields', 'limit', 'from']));
  });

  it('applies the plan stats window to the activity preset and reports it', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-21T12:00:00Z'));
    try {
      const res = await GET(makeRequest({ fields: 'activity', from: '2026-01-01' }));
      expect(res.status).toBe(200);
      expect((await res.json()).windowStart).toBe('2026-09-22');
      expect(mockGetStatsWindowDays).toHaveBeenCalledWith(USER);
      expect(mockFetchOwnEntries).toHaveBeenCalledWith({
        userId: USER,
        query: { fields: 'activity', from: '2026-01-01', limit: 1000 },
        windowStart: '2026-09-22',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not window activity for plans with full history', async () => {
    mockGetStatsWindowDays.mockResolvedValue(null);
    const res = await GET(makeRequest({ fields: 'activity' }));
    expect((await res.json()).windowStart).toBeNull();
  });

  it('never windows the streak/calendar (dates) preset', async () => {
    await GET(makeRequest({ fields: 'dates', from: '2025-10-21T00:00:00.000Z' }));
    expect(mockGetStatsWindowDays).not.toHaveBeenCalled();
    expect(mockFetchOwnEntries).toHaveBeenCalledWith(expect.objectContaining({ windowStart: null }));
  });

  it('returns a generic 500 when the query fails', async () => {
    mockFetchOwnEntries.mockResolvedValue({ ok: false });
    const res = await GET(makeRequest());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Error interno' });
  });
});
