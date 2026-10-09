import { describe, it, expect } from 'vitest';
import { safeCallbackPath, callbackPathFromSearch } from '../safe-redirect';

describe('safeCallbackPath', () => {
  it('accepts same-origin relative paths with query strings', () => {
    expect(safeCallbackPath('/precios')).toBe('/precios');
    expect(safeCallbackPath('/precios?plan=pro&interval=annual')).toBe('/precios?plan=pro&interval=annual');
  });

  it('falls back on empty or missing values', () => {
    expect(safeCallbackPath(null)).toBe('/');
    expect(safeCallbackPath(undefined)).toBe('/');
    expect(safeCallbackPath('', '/feed')).toBe('/feed');
  });

  it('rejects absolute and protocol-relative URLs', () => {
    expect(safeCallbackPath('https://evil.com')).toBe('/');
    expect(safeCallbackPath('//evil.com')).toBe('/');
    expect(safeCallbackPath('/\\evil.com')).toBe('/');
    expect(safeCallbackPath('javascript:alert(1)')).toBe('/');
  });

  it('rejects backslashes, control characters and overly long values', () => {
    expect(safeCallbackPath('/a\\b')).toBe('/');
    expect(safeCallbackPath('/a\nb')).toBe('/');
    expect(safeCallbackPath(`/${'a'.repeat(600)}`)).toBe('/');
  });
});

describe('callbackPathFromSearch', () => {
  it('reads and validates the callbackUrl query param', () => {
    expect(callbackPathFromSearch('?callbackUrl=%2Fprecios%3Finterval%3Dannual')).toBe('/precios?interval=annual');
    expect(callbackPathFromSearch('?callbackUrl=https%3A%2F%2Fevil.com')).toBe('/');
    expect(callbackPathFromSearch('', '/feed')).toBe('/feed');
  });
});
