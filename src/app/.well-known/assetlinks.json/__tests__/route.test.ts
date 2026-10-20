import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { GET } from '../route';

const FP = 'AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA';

describe('GET /.well-known/assetlinks.json', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('returns 404 with no body when env vars are unset', async () => {
    vi.stubEnv('ANDROID_PACKAGE_NAME', '');
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', '');
    const res = await GET();
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
  });

  it('returns 404 when the fingerprint is invalid', async () => {
    vi.stubEnv('ANDROID_PACKAGE_NAME', 'es.beshy.whisper');
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', 'not-a-fingerprint');
    const res = await GET();
    expect(res.status).toBe(404);
  });

  it('serves Digital Asset Links as application/json', async () => {
    vi.stubEnv('ANDROID_PACKAGE_NAME', 'es.beshy.whisper');
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', FP);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(await res.json()).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'es.beshy.whisper',
          sha256_cert_fingerprints: [FP],
        },
      },
    ]);
  });

  it('reads env at request time, not at import time', async () => {
    vi.stubEnv('ANDROID_PACKAGE_NAME', 'es.beshy.whisper');
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', FP);
    expect((await GET()).status).toBe(200);
    vi.stubEnv('ANDROID_PACKAGE_NAME', '');
    expect((await GET()).status).toBe(404);
  });
});
