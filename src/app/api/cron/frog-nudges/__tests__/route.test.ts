import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  sendFrogNudges: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/frog-nudges', () => ({ sendFrogNudges: mocks.sendFrogNudges }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));

import { GET, POST } from '../route';

const SECRET = 'cron-secret-for-frog-tests';
const original = process.env.CRON_SECRET;

function request(method: 'GET' | 'POST', auth?: string): NextRequest {
  return new NextRequest('http://localhost/api/cron/frog-nudges', {
    method,
    headers: auth ? { authorization: auth } : {},
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  mocks.sendFrogNudges.mockResolvedValue({ candidates: 2, sent: 1 });
});

afterAll(() => {
  process.env.CRON_SECRET = original;
});

describe('/api/cron/frog-nudges', () => {
  it('returns 500 when CRON_SECRET is missing', async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(request('GET', `Bearer ${SECRET}`))).status).toBe(500);
    expect(mocks.sendFrogNudges).not.toHaveBeenCalled();
  });

  it('returns 401 without or with a wrong bearer', async () => {
    expect((await GET(request('GET'))).status).toBe(401);
    expect((await POST(request('POST', 'Bearer nope'))).status).toBe(401);
    expect(mocks.sendFrogNudges).not.toHaveBeenCalled();
  });

  it('runs the nudges with a valid bearer on GET and POST', async () => {
    const response = await GET(request('GET', `Bearer ${SECRET}`));
    expect(response.status).toBe(200);
    expect((await response.json()).results).toEqual({ candidates: 2, sent: 1 });
    expect((await POST(request('POST', `Bearer ${SECRET}`))).status).toBe(200);
  });

  it('returns 500 when processing fails', async () => {
    mocks.sendFrogNudges.mockRejectedValueOnce(new Error('x')).mockRejectedValueOnce('raw');
    expect((await GET(request('GET', `Bearer ${SECRET}`))).status).toBe(500);
    expect((await GET(request('GET', `Bearer ${SECRET}`))).status).toBe(500);
    expect(mocks.logger.error).toHaveBeenCalledTimes(2);
  });
});
