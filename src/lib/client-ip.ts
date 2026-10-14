/**
 * Resolución de la IP del cliente detrás de nginx.
 *
 * nginx (whisper.beshy.es y staging) hace:
 *   proxy_set_header X-Real-IP $remote_addr;
 *   proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
 *
 * `X-Real-IP` lo fija nginx con la IP del socket, así que el cliente no puede
 * falsearlo. `$proxy_add_x_forwarded_for` AÑADE `$remote_addr` al final de lo
 * que mandó el cliente: la primera entrada es arbitraria (la controla el
 * atacante) y solo la última la ha escrito nuestro proxy. Por eso nunca se usa
 * la primera entrada.
 *
 * Sin dependencias de Node: lo usa también el middleware (Edge Runtime).
 */

export const UNKNOWN_CLIENT_IP = 'unknown';

const MAX_IP_LENGTH = 45;
const IP_CHARS_REGEX = /^[0-9a-fA-F:.]+$/;

type HeaderValue = string | readonly string[] | undefined;

export type HeaderRecord = Readonly<Record<string, HeaderValue>>;

export type HeaderSource = Headers | HeaderRecord;

/** `name` en minúsculas: Node (IncomingHttpHeaders) ya normaliza así las claves. */
function readHeader(headers: HeaderSource, name: string): string | undefined {
  if (headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  const value = headers[name];
  if (Array.isArray(value)) {
    return value.join(',');
  }
  return typeof value === 'string' ? value : undefined;
}

function sanitizeIp(candidate: string | undefined): string | null {
  const trimmed = candidate?.trim();
  if (!trimmed || trimmed.length > MAX_IP_LENGTH || !IP_CHARS_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function lastForwardedEntry(forwardedFor: string | undefined): string | undefined {
  if (!forwardedFor) return undefined;
  const entries = forwardedFor.split(',');
  return entries[entries.length - 1];
}

export function getClientIp(headers: HeaderSource): string {
  return (
    sanitizeIp(readHeader(headers, 'x-real-ip')) ??
    sanitizeIp(lastForwardedEntry(readHeader(headers, 'x-forwarded-for'))) ??
    UNKNOWN_CLIENT_IP
  );
}
