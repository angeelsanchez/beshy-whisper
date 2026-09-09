export const COOKIE_CONSENT_STORAGE_KEY = 'beshy-cookie-consent';

export type CookieConsent = 'accepted' | 'rejected';

export function readCookieConsent(): CookieConsent | null {
  if (typeof window === 'undefined') return null;

  try {
    const value = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    return null;
  }
}

export function writeCookieConsent(consent: CookieConsent): void {
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, consent);
  } catch {
    // localStorage puede no estar disponible (modo privado, cuota); la
    // preferencia simplemente no persiste y se volverá a preguntar.
  }
}
