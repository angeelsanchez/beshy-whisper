/**
 * Fusión de mensajes de chat (DM e iniciativas) tras un aviso de Realtime.
 *
 * Con la migración RLS (20261014000002) el evento INSERT de Realtime llega sin
 * `content` ni remitente: solo sirve como aviso. Los hooks recargan la última
 * página por API (con sesión) y la fusionan aquí con lo que ya hay en pantalla.
 */

export const TEMP_MESSAGE_PREFIX = 'temp-';
export const CHAT_PAGE_SIZE = 30;

interface ChatMessageLike {
  readonly id: string;
  readonly content: string;
  readonly created_at: string;
}

export function isTempMessageId(id: string): boolean {
  return id.startsWith(TEMP_MESSAGE_PREFIX);
}

function timeOf(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Fusiona la última página recibida (orden ascendente) con los mensajes actuales.
 * - Un mensaje que ya existe se sustituye por la versión del servidor.
 * - Un mensaje optimista (`temp-…`) se sustituye por el real del mismo remitente
 *   y contenido, para no duplicar la burbuja.
 * - El resto de mensajes nuevos se añaden; el resultado queda ordenado por fecha.
 */
export function mergeLatestMessages<T extends ChatMessageLike>(
  current: ReadonlyArray<T>,
  latestAscending: ReadonlyArray<T>,
  senderOf: (message: T) => string,
): T[] {
  const latestById = new Map(latestAscending.map((m) => [m.id, m]));
  const currentIds = new Set(current.filter((m) => !isTempMessageId(m.id)).map((m) => m.id));
  const consumed = new Set<string>();

  const matchTemp = (temp: T): T | undefined =>
    latestAscending.find(
      (m) =>
        !consumed.has(m.id) &&
        !currentIds.has(m.id) &&
        senderOf(m) === senderOf(temp) &&
        m.content === temp.content,
    );

  const merged = current.map((message) => {
    const replacement = isTempMessageId(message.id) ? matchTemp(message) : latestById.get(message.id);
    if (!replacement) return message;
    consumed.add(replacement.id);
    return replacement;
  });

  for (const message of latestAscending) {
    if (!consumed.has(message.id) && !currentIds.has(message.id)) merged.push(message);
  }

  return merged
    .map((message, index) => ({ message, index }))
    .sort((a, b) => timeOf(a.message.created_at) - timeOf(b.message.created_at) || a.index - b.index)
    .map(({ message }) => message);
}

function isMessageList<T>(value: unknown): value is T[] {
  return Array.isArray(value) && value.every((m) => typeof m === 'object' && m !== null && 'id' in m);
}

/**
 * Pide la página más reciente a la API (que devuelve orden descendente) y la
 * devuelve en orden ascendente. `null` si la respuesta no es válida.
 */
export async function fetchLatestMessages<T extends ChatMessageLike>(url: string): Promise<T[] | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const body: unknown = await res.json();
  if (typeof body !== 'object' || body === null) return null;
  const { messages } = body as { messages?: unknown };
  if (!isMessageList<T>(messages)) return null;
  return [...messages].reverse();
}
