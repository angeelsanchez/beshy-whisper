import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getTownView: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/town-store', () => ({ getTownView: mocks.getTownView }));

import { GET } from '../route';
import { invalid, readJson, serverError, visitDenied } from '../town-route-helpers';
import { USER_ID, jsonRequest, sampleTown, session } from './route-test-utils';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
});

describe('GET /api/town', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(mocks.getTownView).not.toHaveBeenCalled();
  });

  it('returns the caller’s own derived town', async () => {
    const town = sampleTown();
    mocks.getTownView.mockResolvedValue(town);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mocks.getTownView).toHaveBeenCalledWith(USER_ID, expect.any(Date));
    expect((await res.json()).town.districts[0].level).toBe(2);
  });

  it('returns 500 without leaking details', async () => {
    mocks.getTownView.mockRejectedValue(new Error('secret db detail'));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});

describe('town route helpers', () => {
  it('reads JSON or null', async () => {
    expect(await readJson(jsonRequest('/x', 'POST', { a: 1 }))).toEqual({ a: 1 });
    expect(await readJson(jsonRequest('/x', 'POST', '{bad'))).toBeNull();
  });

  it('builds error responses', async () => {
    expect((await invalid().json()).details).toBeUndefined();
    const err = serverError('ctx', 'plain string');
    expect(err.status).toBe(500);
    expect(mocks.logger.error).toHaveBeenCalledWith('Error in ctx', { detail: 'plain string' });
    expect(visitDenied('self').status).toBe(400);
    expect(visitDenied('not_found').status).toBe(404);
    expect(visitDenied('not_mutual').status).toBe(403);
    expect(visitDenied('closed').status).toBe(403);
  });
});
