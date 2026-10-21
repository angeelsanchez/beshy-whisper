import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { constants, mockWarn, mockError } = vi.hoisted(() => ({
  constants: { IS_STAGING: false },
  mockWarn: vi.fn(),
  mockError: vi.fn(),
}));

vi.mock('@/lib/constants', () => ({
  get IS_STAGING(): boolean {
    return constants.IS_STAGING;
  },
}));
vi.mock('@/lib/logger', () => ({ logger: { error: mockError, warn: mockWarn, info: vi.fn() } }));

import { verifyRecaptcha, isRecaptchaBypassed, RECAPTCHA_VERIFY_URL } from '../recaptcha';

const mockFetch = vi.fn();

function googleSays(body: unknown, ok = true): void {
  mockFetch.mockResolvedValueOnce({ ok, json: () => Promise.resolve(body) });
}

describe('recaptcha', () => {
  beforeEach(() => {
    constants.IS_STAGING = false;
    mockFetch.mockReset();
    mockWarn.mockReset();
    mockError.mockReset();
    vi.stubGlobal('fetch', mockFetch);
    vi.stubEnv('RECAPTCHA_SECRET_KEY', 'secret');
    vi.stubEnv('E2E_BYPASS_RECAPTCHA', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('only bypasses in staging with the flag set', () => {
    vi.stubEnv('E2E_BYPASS_RECAPTCHA', 'true');
    expect(isRecaptchaBypassed()).toBe(false);
    constants.IS_STAGING = true;
    expect(isRecaptchaBypassed()).toBe(true);
    vi.stubEnv('E2E_BYPASS_RECAPTCHA', 'false');
    expect(isRecaptchaBypassed()).toBe(false);
  });

  it('skips Google entirely when bypassed', async () => {
    constants.IS_STAGING = true;
    vi.stubEnv('E2E_BYPASS_RECAPTCHA', 'true');
    expect(await verifyRecaptcha('anything', 'support')).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('posts the secret in the body, not the URL', async () => {
    googleSays({ success: true, score: 0.9, action: 'support' });
    expect(await verifyRecaptcha('tok', 'support')).toBe(true);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(RECAPTCHA_VERIFY_URL);
    expect(init.method).toBe('POST');
    expect(new URLSearchParams(init.body).get('secret')).toBe('secret');
    expect(new URLSearchParams(init.body).get('response')).toBe('tok');
  });

  it('accepts a success without score or action', async () => {
    googleSays({ success: true });
    expect(await verifyRecaptcha('tok', 'support')).toBe(true);
  });

  it('rejects failures, low scores, other actions and odd payloads', async () => {
    googleSays({ success: false });
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    googleSays({ success: true, score: 0.3 });
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    googleSays({ success: true, score: 0.9, action: 'login_register' });
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    googleSays(null);
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    googleSays({ success: true }, false);
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
  });

  it('fails closed without a secret', async () => {
    vi.stubEnv('RECAPTCHA_SECRET_KEY', '');
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockError).toHaveBeenCalled();
  });

  it('fails closed on network errors', async () => {
    mockFetch.mockRejectedValueOnce(new Error('timeout'));
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    mockFetch.mockRejectedValueOnce('boom');
    expect(await verifyRecaptcha('tok', 'support')).toBe(false);
    expect(mockWarn).toHaveBeenCalledTimes(2);
  });
});
