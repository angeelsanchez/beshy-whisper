import { IS_STAGING } from '@/lib/constants';
import { logger } from '@/lib/logger';

export const RECAPTCHA_VERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';
export const RECAPTCHA_MIN_SCORE = 0.5;
export const RECAPTCHA_TIMEOUT_MS = 5000;

interface RecaptchaResponse {
  readonly success?: unknown;
  readonly score?: unknown;
  readonly action?: unknown;
}

/** Igual que en /api/auth/register: el bypass solo existe en staging, en producción se ignora. */
export function isRecaptchaBypassed(): boolean {
  return IS_STAGING && process.env.E2E_BYPASS_RECAPTCHA === 'true';
}

function isAcceptable(result: RecaptchaResponse, expectedAction: string): boolean {
  if (result.success !== true) return false;
  if (typeof result.score === 'number' && result.score < RECAPTCHA_MIN_SCORE) return false;
  return result.action === undefined || result.action === expectedAction;
}

/**
 * Verifica un token de reCAPTCHA v3. Falla cerrado: sin secreto, con error de
 * red o con una respuesta inesperada devuelve `false`. El secreto va en el
 * cuerpo (no en la URL) para que no acabe en logs de proxies.
 */
export async function verifyRecaptcha(token: string, expectedAction: string): Promise<boolean> {
  if (isRecaptchaBypassed()) return true;

  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    logger.error('RECAPTCHA_SECRET_KEY is not configured');
    return false;
  }

  try {
    const res = await fetch(RECAPTCHA_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }).toString(),
      signal: AbortSignal.timeout(RECAPTCHA_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const result: unknown = await res.json();
    return typeof result === 'object' && result !== null && isAcceptable(result as RecaptchaResponse, expectedAction);
  } catch (err) {
    logger.warn('reCAPTCHA verification failed', { detail: err instanceof Error ? err.message : String(err) });
    return false;
  }
}
