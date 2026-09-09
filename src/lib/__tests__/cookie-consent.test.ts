import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readCookieConsent, writeCookieConsent, COOKIE_CONSENT_STORAGE_KEY } from '../cookie-consent';

describe('cookie-consent', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns null when nothing is stored', () => {
    expect(readCookieConsent()).toBeNull();
  });

  it('returns null for a garbage stored value', () => {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, 'maybe');
    expect(readCookieConsent()).toBeNull();
  });

  it('round-trips accepted', () => {
    writeCookieConsent('accepted');
    expect(readCookieConsent()).toBe('accepted');
  });

  it('round-trips rejected', () => {
    writeCookieConsent('rejected');
    expect(readCookieConsent()).toBe('rejected');
  });

  it('readCookieConsent returns null when localStorage throws', () => {
    const spy = vi.spyOn(window.localStorage.__proto__, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readCookieConsent()).toBeNull();
    spy.mockRestore();
  });

  it('writeCookieConsent does not throw when localStorage throws', () => {
    const spy = vi.spyOn(window.localStorage.__proto__, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => writeCookieConsent('accepted')).not.toThrow();
    spy.mockRestore();
  });
});
