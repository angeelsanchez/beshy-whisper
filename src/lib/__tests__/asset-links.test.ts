import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockWarn } = vi.hoisted(() => ({ mockWarn: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { warn: mockWarn, error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { buildAssetLinks } from '../asset-links';

const FP_A = 'AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA:AA';
const FP_B_LOWER = '0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f:0f';
const FP_B = FP_B_LOWER.toUpperCase();

describe('buildAssetLinks', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns null when package name is missing', () => {
    expect(buildAssetLinks({ packageName: undefined, fingerprints: FP_A })).toBeNull();
  });

  it('returns null when fingerprints are missing or blank', () => {
    expect(buildAssetLinks({ packageName: 'es.beshy.whisper', fingerprints: undefined })).toBeNull();
    expect(buildAssetLinks({ packageName: 'es.beshy.whisper', fingerprints: '  ' })).toBeNull();
    expect(buildAssetLinks({ packageName: '  ', fingerprints: FP_A })).toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('builds a handle_all_urls statement for one fingerprint', () => {
    expect(buildAssetLinks({ packageName: 'es.beshy.whisper', fingerprints: FP_A })).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'es.beshy.whisper',
          sha256_cert_fingerprints: [FP_A],
        },
      },
    ]);
  });

  it('supports several comma-separated fingerprints, trims, uppercases and dedupes', () => {
    const result = buildAssetLinks({
      packageName: ' es.beshy.whisper ',
      fingerprints: ` ${FP_A} , ${FP_B_LOWER},${FP_A},`,
    });
    expect(result?.[0].target.sha256_cert_fingerprints).toEqual([FP_A, FP_B]);
    expect(result?.[0].target.package_name).toBe('es.beshy.whisper');
  });

  it('returns null and warns when a fingerprint is malformed', () => {
    expect(buildAssetLinks({ packageName: 'es.beshy.whisper', fingerprints: `${FP_A},ZZ:11` })).toBeNull();
    expect(mockWarn).toHaveBeenCalledTimes(1);
  });

  it('returns null and warns when the package name is malformed', () => {
    expect(buildAssetLinks({ packageName: 'nodots', fingerprints: FP_A })).toBeNull();
    expect(buildAssetLinks({ packageName: 'es.beshy.1bad', fingerprints: FP_A })).toBeNull();
    expect(buildAssetLinks({ packageName: 'es.beshy"x', fingerprints: FP_A })).toBeNull();
    expect(mockWarn).toHaveBeenCalledTimes(3);
  });
});
