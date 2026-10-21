import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

let middleware: (request: NextRequest) => ReturnType<typeof import('../middleware')['middleware']>;

beforeEach(async () => {
  vi.resetModules();
  const mod = await import('../middleware');
  middleware = mod.middleware;
});

function makeRequest(path: string, ip = '127.0.0.1'): NextRequest {
  const req = new NextRequest(`http://localhost${path}`, { method: 'GET' });
  req.headers.set('x-forwarded-for', ip);
  return req;
}

async function exhaust(path: string, ip: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) {
    await middleware(makeRequest(path, ip));
  }
}

describe('middleware', () => {
  it('passes through non-API routes', async () => {
    const res = await middleware(makeRequest('/about'));
    expect(res.status).toBe(200);
  });

  it('allows API requests within rate limit', async () => {
    const res = await middleware(makeRequest('/api/likes', '10.0.0.1'));
    expect(res.status).toBe(200);
  });

  it('returns 429 when rate limit exceeded for register', async () => {
    const ip = '10.0.0.2';
    for (let i = 0; i < 5; i++) {
      await middleware(makeRequest('/api/auth/register', ip));
    }
    const res = await middleware(makeRequest('/api/auth/register', ip));
    expect(res.status).toBe(429);
    const retryAfter = res.headers.get('Retry-After');
    expect(retryAfter).toBeDefined();
  });

  it('allows requests from different IPs independently', async () => {
    for (let i = 0; i < 5; i++) {
      await middleware(makeRequest('/api/auth/register', '10.0.0.3'));
    }
    const res = await middleware(makeRequest('/api/auth/register', '10.0.0.4'));
    expect(res.status).toBe(200);
  });

  it('uses default limit for unknown API paths', async () => {
    const ip = '10.0.0.5';
    for (let i = 0; i < 60; i++) {
      await middleware(makeRequest('/api/some/other', ip));
    }
    const res = await middleware(makeRequest('/api/some/other', ip));
    expect(res.status).toBe(429);
  });

  it('returns 429 when check-lockout rate limit exceeded (5/min)', async () => {
    const ip = '10.0.0.10';
    for (let i = 0; i < 5; i++) {
      await middleware(makeRequest('/api/auth/check-lockout', ip));
    }
    const res = await middleware(makeRequest('/api/auth/check-lockout', ip));
    expect(res.status).toBe(429);
  });

  it('returns 429 when callback rate limit exceeded (5/min)', async () => {
    const ip = '10.0.0.11';
    for (let i = 0; i < 5; i++) {
      await middleware(makeRequest('/api/auth/callback', ip));
    }
    const res = await middleware(makeRequest('/api/auth/callback', ip));
    expect(res.status).toBe(429);
  });

  it('allows check-lockout requests within limit', async () => {
    const ip = '10.0.0.12';
    for (let i = 0; i < 4; i++) {
      await middleware(makeRequest('/api/auth/check-lockout', ip));
    }
    const res = await middleware(makeRequest('/api/auth/check-lockout', ip));
    expect(res.status).toBe(200);
  });

  it('ignores a spoofed first X-Forwarded-For entry (uses the one appended by nginx)', async () => {
    const realIp = '10.0.1.1';
    for (let i = 0; i < 5; i++) {
      await middleware(makeRequest('/api/auth/register', `198.51.100.${i}, ${realIp}`));
    }
    const res = await middleware(makeRequest('/api/auth/register', `198.51.100.99, ${realIp}`));
    expect(res.status).toBe(429);
  });

  it('keys the limit on X-Real-IP when nginx sets it', async () => {
    for (let i = 0; i < 5; i++) {
      const req = makeRequest('/api/auth/register', `198.51.100.${i}`);
      req.headers.set('x-real-ip', '10.0.1.2');
      await middleware(req);
    }
    const req = makeRequest('/api/auth/register', '198.51.100.200');
    req.headers.set('x-real-ip', '10.0.1.2');
    const res = await middleware(req);
    expect(res.status).toBe(429);
  });

  it('never rate limits the Stripe webhook', async () => {
    const ip = '10.0.1.3';
    await exhaust('/api/webhooks/stripe', ip, 50);
    const res = await middleware(makeRequest('/api/webhooks/stripe', ip));
    expect(res.status).toBe(200);
    expect(res.headers.get('X-RateLimit-Limit')).toBeNull();
  });

  it('keeps 10/min for other webhooks', async () => {
    const ip = '10.0.1.4';
    await exhaust('/api/webhooks/like-notification', ip, 10);
    const res = await middleware(makeRequest('/api/webhooks/like-notification', ip));
    expect(res.status).toBe(429);
  });

  it('does not exempt paths that only share the stripe prefix', async () => {
    const ip = '10.0.1.5';
    await exhaust('/api/webhooks/stripe-other', ip, 10);
    const res = await middleware(makeRequest('/api/webhooks/stripe-other', ip));
    expect(res.status).toBe(429);
  });

  it('limits billing to 10/min', async () => {
    const ip = '10.0.1.6';
    await exhaust('/api/billing/checkout', ip, 10);
    const res = await middleware(makeRequest('/api/billing/checkout', ip));
    expect(res.status).toBe(429);
    expect(res.headers.get('X-RateLimit-Limit')).toBe('10');
  });

  it.each(['/api/generate-image', '/api/generate-pdf'])('limits %s to 5/min', async (path) => {
    const ip = '10.0.1.7';
    await exhaust(path, ip, 5);
    const res = await middleware(makeRequest(path, ip));
    expect(res.status).toBe(429);
    expect(res.headers.get('X-RateLimit-Limit')).toBe('5');
  });

  it.each([
    ['/api/user/export', 2],
    ['/api/reports', 10],
    ['/api/support', 5],
    ['/api/focus/sessions', 30],
    ['/api/frogs', 60],
    ['/api/town', 60],
  ] as const)('limits %s to %i/min', async (path, max) => {
    const ip = `10.0.2.${max}`;
    await exhaust(path, ip, max);
    const res = await middleware(makeRequest(path, ip));
    expect(res.status).toBe(429);
    expect(res.headers.get('X-RateLimit-Limit')).toBe(String(max));
  });

  it('does not rate limit health or internal routes', async () => {
    const ip = '10.0.1.8';
    await exhaust('/api/health', ip, 100);
    expect((await middleware(makeRequest('/api/health', ip))).status).toBe(200);
    await exhaust('/api/internal/anything', ip, 100);
    expect((await middleware(makeRequest('/api/internal/anything', ip))).status).toBe(200);
  });
});
