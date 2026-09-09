import { describe, it, expect, afterEach, vi } from 'vitest';

const ORIGINAL_APP_ENV = process.env.NEXT_PUBLIC_APP_ENV;

afterEach(() => {
  if (ORIGINAL_APP_ENV === undefined) {
    delete process.env.NEXT_PUBLIC_APP_ENV;
  } else {
    process.env.NEXT_PUBLIC_APP_ENV = ORIGINAL_APP_ENV;
  }
});

describe('robots', () => {
  it('disallows everything and omits the sitemap when staging', async () => {
    process.env.NEXT_PUBLIC_APP_ENV = 'staging';
    vi.resetModules();
    const { default: robots } = await import('../robots');

    const result = robots();

    expect(result.rules).toEqual([{ userAgent: '*', disallow: ['/'] }]);
    expect(result.sitemap).toBeUndefined();
  });

  it('allows the public routes and links the sitemap in production', async () => {
    delete process.env.NEXT_PUBLIC_APP_ENV;
    vi.resetModules();
    const { default: robots } = await import('../robots');

    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;

    expect(rules?.allow).toEqual(['/', '/login', '/guest', '/precios']);
    expect(rules?.disallow).toContain('/legal/');
    expect(result.sitemap).toContain('/sitemap.xml');
  });
});
