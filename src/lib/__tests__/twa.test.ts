import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TWA_CHANGE_EVENT,
  TWA_COOKIE_NAME,
  TWA_REFERRER_PREFIX,
  TWA_STORAGE_KEY,
  detectAndPersistTwa,
  detectTwa,
  isTwa,
  isTwaCookieValue,
  parseTwaCookie,
  persistTwa,
  subscribeToTwa,
} from '../twa';

function clearCookie(): void {
  document.cookie = `${TWA_COOKIE_NAME}=; Path=/; Max-Age=0`;
}

function setUrl(search: string): void {
  window.history.replaceState({}, '', `/${search}`);
}

function setReferrer(value: string): void {
  Object.defineProperty(document, 'referrer', { value, configurable: true });
}

beforeEach(() => {
  clearCookie();
  sessionStorage.clear();
  setUrl('');
  setReferrer('');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('detectTwa', () => {
  it('detects ?source=twa', () => {
    expect(detectTwa({ search: '?source=twa', referrer: '' })).toBe(true);
  });

  it('detects the Android app referrer', () => {
    expect(detectTwa({ search: '', referrer: `${TWA_REFERRER_PREFIX}/` })).toBe(true);
    expect(detectTwa({ search: '', referrer: TWA_REFERRER_PREFIX })).toBe(true);
  });

  it('ignores the PWA source, other apps and empty signals', () => {
    expect(detectTwa({ search: '?source=pwa', referrer: '' })).toBe(false);
    expect(detectTwa({ search: '?utm=twa', referrer: '' })).toBe(false);
    expect(detectTwa({ search: '', referrer: 'android-app://com.other.app' })).toBe(false);
    expect(detectTwa({ search: '', referrer: 'https://google.com/' })).toBe(false);
    expect(detectTwa({ search: '', referrer: '' })).toBe(false);
  });
});

describe('isTwaCookieValue', () => {
  it('is true only for "1"', () => {
    expect(isTwaCookieValue('1')).toBe(true);
    expect(isTwaCookieValue('0')).toBe(false);
    expect(isTwaCookieValue('')).toBe(false);
    expect(isTwaCookieValue(undefined)).toBe(false);
    expect(isTwaCookieValue(null)).toBe(false);
  });
});

describe('parseTwaCookie', () => {
  it('finds the cookie among others', () => {
    expect(parseTwaCookie('a=b; bsy_twa=1; c=d')).toBe(true);
    expect(parseTwaCookie('bsy_twa=1')).toBe(true);
  });

  it('rejects missing, other values and look-alike names', () => {
    expect(parseTwaCookie('')).toBe(false);
    expect(parseTwaCookie('bsy_twa=0')).toBe(false);
    expect(parseTwaCookie('x_bsy_twa=1')).toBe(false);
    expect(parseTwaCookie('bsy_twa=10')).toBe(false);
  });
});

describe('isTwa', () => {
  it('is false by default', () => {
    expect(isTwa()).toBe(false);
  });

  it('reads the session flag', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    expect(isTwa()).toBe(true);
  });

  it('reads the cookie', () => {
    document.cookie = `${TWA_COOKIE_NAME}=1; Path=/`;
    expect(isTwa()).toBe(true);
  });

  it('detects the launch URL without persisting', () => {
    setUrl('?source=twa');
    expect(isTwa()).toBe(true);
    expect(sessionStorage.getItem(TWA_STORAGE_KEY)).toBeNull();
    expect(document.cookie).not.toContain(TWA_COOKIE_NAME);
  });

  it('detects the referrer', () => {
    setReferrer(`${TWA_REFERRER_PREFIX}/`);
    expect(isTwa()).toBe(true);
  });

  it('survives blocked sessionStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isTwa()).toBe(false);
    document.cookie = `${TWA_COOKIE_NAME}=1; Path=/`;
    expect(isTwa()).toBe(true);
  });

  it('is false on the server', () => {
    vi.stubGlobal('window', undefined);
    expect(isTwa()).toBe(false);
  });
});

describe('persistTwa', () => {
  it('writes sessionStorage and a session cookie, then notifies', () => {
    const listener = vi.fn();
    window.addEventListener(TWA_CHANGE_EVENT, listener);
    persistTwa();
    window.removeEventListener(TWA_CHANGE_EVENT, listener);
    expect(sessionStorage.getItem(TWA_STORAGE_KEY)).toBe('1');
    expect(document.cookie).toContain(`${TWA_COOKIE_NAME}=1`);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('sets SameSite=Lax, Path=/ and no expiry', () => {
    const setter = vi.spyOn(document, 'cookie', 'set');
    persistTwa();
    const written = String(setter.mock.calls[0][0]);
    expect(written).toBe(`${TWA_COOKIE_NAME}=1; Path=/; SameSite=Lax`);
    expect(written).not.toMatch(/max-age|expires/i);
  });

  it('adds Secure on https', () => {
    vi.stubGlobal('location', { ...window.location, protocol: 'https:' });
    const setter = vi.spyOn(document, 'cookie', 'set');
    persistTwa();
    expect(String(setter.mock.calls[0][0])).toBe(`${TWA_COOKIE_NAME}=1; Path=/; SameSite=Lax; Secure`);
  });

  it('still writes the cookie when sessionStorage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    persistTwa();
    expect(document.cookie).toContain(`${TWA_COOKIE_NAME}=1`);
  });

  it('does nothing on the server', () => {
    vi.stubGlobal('window', undefined);
    expect(() => persistTwa()).not.toThrow();
  });
});

describe('detectAndPersistTwa', () => {
  it('persists when the launch URL says twa', () => {
    setUrl('?source=twa');
    expect(detectAndPersistTwa()).toBe(true);
    expect(sessionStorage.getItem(TWA_STORAGE_KEY)).toBe('1');
    expect(document.cookie).toContain(`${TWA_COOKIE_NAME}=1`);
  });

  it('persists when the referrer is the Android app', () => {
    setReferrer(`${TWA_REFERRER_PREFIX}/`);
    expect(detectAndPersistTwa()).toBe(true);
    expect(document.cookie).toContain(`${TWA_COOKIE_NAME}=1`);
  });

  it('does not persist again when both stores are already set', () => {
    persistTwa();
    setUrl('?source=twa');
    const listener = vi.fn();
    window.addEventListener(TWA_CHANGE_EVENT, listener);
    expect(detectAndPersistTwa()).toBe(true);
    window.removeEventListener(TWA_CHANGE_EVENT, listener);
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps reporting true after navigation lost the signals', () => {
    persistTwa();
    setUrl('');
    expect(detectAndPersistTwa()).toBe(true);
  });

  it('reports true from the cookie alone', () => {
    document.cookie = `${TWA_COOKIE_NAME}=1; Path=/`;
    expect(detectAndPersistTwa()).toBe(true);
  });

  it('is false and writes nothing on a normal visit', () => {
    expect(detectAndPersistTwa()).toBe(false);
    expect(sessionStorage.getItem(TWA_STORAGE_KEY)).toBeNull();
    expect(document.cookie).not.toContain(TWA_COOKIE_NAME);
  });

  it('is false on the server', () => {
    vi.stubGlobal('window', undefined);
    expect(detectAndPersistTwa()).toBe(false);
  });
});

describe('subscribeToTwa', () => {
  it('calls back on change and stops after unsubscribe', () => {
    const onChange = vi.fn();
    const unsubscribe = subscribeToTwa(onChange);
    window.dispatchEvent(new Event(TWA_CHANGE_EVENT));
    expect(onChange).toHaveBeenCalledTimes(1);
    unsubscribe();
    window.dispatchEvent(new Event(TWA_CHANGE_EVENT));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
