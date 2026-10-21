import { describe, it, expect } from 'vitest';
import sitemap from '@/app/sitemap';
import { BASE_URL } from '@/lib/constants';

describe('sitemap', () => {
  it('lists the public help page', () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toContain(`${BASE_URL}/ayuda`);
    expect(urls).toContain(`${BASE_URL}/precios`);
  });
});
