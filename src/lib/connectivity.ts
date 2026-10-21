const NETWORK_FAILURE_PATTERN = /failed to fetch|networkerror|network request failed|load failed|fetch failed/i;
const ABORT_PATTERN = /abort/i;

function readString(value: unknown, key: string): string {
  if (typeof value !== 'object' || value === null) return '';
  const field = (value as Record<string, unknown>)[key];
  return typeof field === 'string' ? field : '';
}

/**
 * ¿Es este error un fallo de red real (sin conexión, DNS, CORS) y no una
 * respuesta del servidor? Un error de PostgREST trae `code` (p. ej. `42501`
 * por RLS) y no es un fallo de red; un `fetch` abortado al navegar tampoco.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (error === null || error === undefined) return false;
  const message = error instanceof Error ? error.message : readString(error, 'message');
  const name = error instanceof Error ? error.name : readString(error, 'name');
  if (name === 'AbortError' || ABORT_PATTERN.test(message)) return false;
  if (readString(error, 'code') !== '') return false;
  return NETWORK_FAILURE_PATTERN.test(message);
}
