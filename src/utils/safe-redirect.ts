const MAX_CALLBACK_PATH_LENGTH = 512;
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

/**
 * Only same-origin relative paths are accepted as post-login destinations.
 * Rejects absolute URLs and protocol-relative / backslash tricks
 * ("//evil.com", "/\\evil.com") so callbackUrl cannot be used as an open
 * redirect.
 */
export function safeCallbackPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || raw.length > MAX_CALLBACK_PATH_LENGTH) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  if (CONTROL_CHARS_REGEX.test(raw) || raw.includes('\\')) return fallback;
  return raw;
}

export function callbackPathFromSearch(search: string, fallback = '/'): string {
  return safeCallbackPath(new URLSearchParams(search).get('callbackUrl'), fallback);
}
