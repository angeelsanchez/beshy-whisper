import { normalizeReferralCode } from '@/utils/referral-helpers';

export const REFERRAL_COOKIE_NAME = 'bsy_ref';
export const REFERRAL_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const MS_PER_SECOND = 1000;
const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
  return Buffer.from(bytes).toString('base64url');
}

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signReferralCookie(code: string, secret: string, now: Date = new Date()): Promise<string> {
  const payload = `${code}.${Math.floor(now.getTime() / MS_PER_SECOND)}`;
  const signature = await crypto.subtle.sign('HMAC', await importKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(signature)}`;
}

/** Returns the referral code if the cookie is authentic and not expired. */
export async function verifyReferralCookie(value: string | undefined, secret: string, now: Date = new Date()): Promise<string | null> {
  if (!value || !secret) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;

  const [rawCode, issuedAtRaw, signature] = parts;
  const code = normalizeReferralCode(rawCode);
  const issuedAt = Number(issuedAtRaw);
  if (!code || code !== rawCode || !Number.isInteger(issuedAt)) return null;

  const ageSeconds = now.getTime() / MS_PER_SECOND - issuedAt;
  if (ageSeconds < 0 || ageSeconds > REFERRAL_COOKIE_MAX_AGE_SECONDS) return null;

  const valid = await crypto.subtle.verify(
    'HMAC',
    await importKey(secret),
    Buffer.from(signature, 'base64url'),
    encoder.encode(`${rawCode}.${issuedAtRaw}`)
  );
  return valid ? code : null;
}
