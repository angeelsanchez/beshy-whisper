import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  buildUserDataExport: vi.fn(),
  claimExportSlot: vi.fn(),
  releaseExportSlot: vi.fn(),
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
  track: vi.fn(),
}));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/product-events', () => ({ track: mocks.track }));
vi.mock('@/lib/data-export', () => ({
  buildUserDataExport: mocks.buildUserDataExport,
  claimExportSlot: mocks.claimExportSlot,
  releaseExportSlot: mocks.releaseExportSlot,
  exportFileName: () => 'beshy-whisper-datos-2026-10-20.json',
}));

import { GET } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

function makeRequest(query = ''): NextRequest {
  return new NextRequest(`http://localhost/api/user/export${query}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID } });
  mocks.claimExportSlot.mockReturnValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.buildUserDataExport.mockResolvedValue({ format: 'beshy-whisper-export', unavailableSections: [], data: {} });
});

describe('GET /api/user/export', () => {
  it('returns 401 without session', async () => {
    mocks.getServerSession.mockResolvedValue(null);
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    expect(mocks.buildUserDataExport).not.toHaveBeenCalled();
  });

  it('returns 400 for an unsupported format', async () => {
    const res = await GET(makeRequest('?format=xml'));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.details.format).toBeDefined();
  });

  it('downloads the export of the session user as an attachment', async () => {
    const res = await GET(makeRequest('?format=json'));

    expect(res.status).toBe(200);
    expect(mocks.buildUserDataExport).toHaveBeenCalledWith(USER_ID, expect.any(Date));
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="beshy-whisper-datos-2026-10-20.json"');
    expect(res.headers.get('Content-Type')).toContain('application/json');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ format: 'beshy-whisper-export' });
  });

  it('tracks data_exported after a successful export', async () => {
    await GET(makeRequest());
    expect(mocks.track).toHaveBeenCalledWith(USER_ID, 'data_exported', { format: 'json' });
  });

  it('does not track rate-limited or failed exports', async () => {
    mocks.claimExportSlot.mockReturnValueOnce({ allowed: false, retryAfterSeconds: 42 });
    await GET(makeRequest());
    mocks.buildUserDataExport.mockRejectedValueOnce(new Error('x'));
    await GET(makeRequest());
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when rate limited', async () => {
    mocks.claimExportSlot.mockReturnValue({ allowed: false, retryAfterSeconds: 42 });
    const res = await GET(makeRequest());
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('42');
    expect(mocks.buildUserDataExport).not.toHaveBeenCalled();
  });

  it('returns 500, releases the slot and hides details on failure', async () => {
    mocks.buildUserDataExport.mockRejectedValue(new Error('relation entries is broken'));
    const res = await GET(makeRequest());
    expect(res.status).toBe(500);
    expect(mocks.releaseExportSlot).toHaveBeenCalledWith(USER_ID);
    expect(JSON.stringify(await res.json())).not.toContain('relation');
    expect(mocks.logger.error).toHaveBeenCalled();
  });

  it('logs non-Error failures too', async () => {
    mocks.buildUserDataExport.mockRejectedValue('boom');
    const res = await GET(makeRequest());
    expect(res.status).toBe(500);
    expect(mocks.logger.error).toHaveBeenCalledWith('Error building user data export', { userId: USER_ID, detail: 'boom' });
  });
});
