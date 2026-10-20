export const TWA_COOKIE_NAME = 'bsy_twa';
export const TWA_STORAGE_KEY = 'bsy_twa';
export const TWA_FLAG_VALUE = '1';
export const TWA_CHANGE_EVENT = 'bsy:twa-change';
export const TWA_SOURCE_PARAM = 'source';
export const TWA_SOURCE_VALUE = 'twa';
export const TWA_REFERRER_PREFIX = 'android-app://es.beshy.whisper';

export interface TwaSignals {
  readonly search: string;
  readonly referrer: string;
}

/** Señales de la primera carga: `?source=twa` (start_url y atajos) o el referrer de la app de Android. */
export function detectTwa({ search, referrer }: TwaSignals): boolean {
  if (referrer.startsWith(TWA_REFERRER_PREFIX)) return true;
  return new URLSearchParams(search).get(TWA_SOURCE_PARAM) === TWA_SOURCE_VALUE;
}

/** Para componentes de servidor: valor de la cookie `bsy_twa` (`cookies().get(TWA_COOKIE_NAME)?.value`). */
export function isTwaCookieValue(value: string | undefined | null): boolean {
  return value === TWA_FLAG_VALUE;
}

export function parseTwaCookie(cookieHeader: string): boolean {
  return cookieHeader
    .split(';')
    .map((part) => part.trim())
    .some((part) => part === `${TWA_COOKIE_NAME}=${TWA_FLAG_VALUE}`);
}

function readSessionFlag(): boolean {
  try {
    return globalThis.sessionStorage.getItem(TWA_STORAGE_KEY) === TWA_FLAG_VALUE;
  } catch {
    return false;
  }
}

function readCookieFlag(): boolean {
  return parseTwaCookie(document.cookie);
}

/** Lectura sin efectos secundarios; falsa en el servidor. */
export function isTwa(): boolean {
  if (typeof window === 'undefined') return false;
  if (readSessionFlag() || readCookieFlag()) return true;
  return detectTwa({ search: window.location.search, referrer: document.referrer });
}

/** Cookie de sesión propia (sin `Max-Age`), legible por el servidor. */
export function persistTwa(): void {
  if (typeof window === 'undefined') return;
  try {
    globalThis.sessionStorage.setItem(TWA_STORAGE_KEY, TWA_FLAG_VALUE);
  } catch {
    // Almacenamiento bloqueado: la cookie sigue valiendo.
  }
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${TWA_COOKIE_NAME}=${TWA_FLAG_VALUE}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(TWA_CHANGE_EVENT));
}

/** Detecta la TWA en la carga actual y, si lo es, guarda la señal para el resto de la sesión. */
export function detectAndPersistTwa(): boolean {
  if (typeof window === 'undefined') return false;
  const detected = detectTwa({ search: window.location.search, referrer: document.referrer });
  if (detected && !(readSessionFlag() && readCookieFlag())) persistTwa();
  return detected || readSessionFlag() || readCookieFlag();
}

export function subscribeToTwa(onChange: () => void): () => void {
  window.addEventListener(TWA_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(TWA_CHANGE_EVENT, onChange);
}
