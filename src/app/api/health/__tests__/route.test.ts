import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockIsRedisAvailable, mockPing } = vi.hoisted(() => ({
  mockIsRedisAvailable: vi.fn(),
  mockPing: vi.fn(),
}));

vi.mock('@/lib/redis', () => ({
  isRedisAvailable: mockIsRedisAvailable,
  getRedisClient: () => ({ ping: mockPing }),
}));

import { GET } from '../route';

const INTERNAL_KEY = 'test-internal-key-0123456789abcdef';

function makeRequest(authorization?: string): NextRequest {
  const headers = new Headers();
  if (authorization) headers.set('authorization', authorization);
  return new NextRequest('http://localhost/api/health', { method: 'GET', headers });
}

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('INTERNAL_API_KEY', INTERNAL_KEY);
    mockIsRedisAvailable.mockReturnValue(false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns only status publicly', async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('returns only status with a wrong key', async () => {
    const res = await GET(makeRequest('Bearer wrong-key'));
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('never returns details when INTERNAL_API_KEY is not configured', async () => {
    vi.stubEnv('INTERNAL_API_KEY', '');
    const res = await GET(makeRequest('Bearer undefined'));
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('returns details with a valid internal key', async () => {
    const res = await GET(makeRequest(`Bearer ${INTERNAL_KEY}`));
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(typeof json.uptime).toBe('number');
    expect(json.memory).toHaveProperty('rss');
    expect(json.redis).toEqual({ available: false, latency: null });
    expect(mockPing).not.toHaveBeenCalled();
  });

  it('reports redis latency when available', async () => {
    mockIsRedisAvailable.mockReturnValue(true);
    mockPing.mockResolvedValue('PONG');
    const json = await (await GET(makeRequest(`Bearer ${INTERNAL_KEY}`))).json();
    expect(json.redis.available).toBe(true);
    expect(typeof json.redis.latency).toBe('number');
  });

  it('reports redis unavailable when ping fails', async () => {
    mockIsRedisAvailable.mockReturnValue(true);
    mockPing.mockRejectedValue(new Error('down'));
    const json = await (await GET(makeRequest(`Bearer ${INTERNAL_KEY}`))).json();
    expect(json.redis).toEqual({ available: false, latency: null });
  });
});
