import { z } from 'zod';
import { logger } from '@/lib/logger';

const ANDROID_PACKAGE_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const SHA256_FINGERPRINT_REGEX = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const HANDLE_ALL_URLS_RELATION = 'delegate_permission/common.handle_all_urls';

const fingerprintSchema = z.string().regex(SHA256_FINGERPRINT_REGEX);
const configSchema = z.object({
  packageName: z.string().regex(ANDROID_PACKAGE_NAME_REGEX),
  fingerprints: z.array(fingerprintSchema).min(1),
});

export interface AssetLinkStatement {
  readonly relation: readonly string[];
  readonly target: {
    readonly namespace: 'android_app';
    readonly package_name: string;
    readonly sha256_cert_fingerprints: readonly string[];
  };
}

export interface AssetLinksEnv {
  readonly packageName: string | undefined;
  readonly fingerprints: string | undefined;
}

function parseFingerprints(raw: string): string[] {
  const normalized = raw
    .split(',')
    .map((value) => value.trim().toUpperCase())
    .filter((value) => value.length > 0);
  return [...new Set(normalized)];
}

/**
 * Devuelve el JSON de Digital Asset Links o `null` si la configuración falta o
 * es inválida (el endpoint responde 404: una TWA sin verificar no debe
 * publicarse con datos a medias).
 */
export function buildAssetLinks(env: AssetLinksEnv): AssetLinkStatement[] | null {
  const packageName = env.packageName?.trim();
  if (!packageName || !env.fingerprints?.trim()) return null;

  const parsed = configSchema.safeParse({
    packageName,
    fingerprints: parseFingerprints(env.fingerprints),
  });
  if (!parsed.success) {
    logger.warn('Invalid Digital Asset Links configuration', {
      fields: Object.keys(parsed.error.flatten().fieldErrors),
    });
    return null;
  }

  return [
    {
      relation: [HANDLE_ALL_URLS_RELATION],
      target: {
        namespace: 'android_app',
        package_name: parsed.data.packageName,
        sha256_cert_fingerprints: parsed.data.fingerprints,
      },
    },
  ];
}
