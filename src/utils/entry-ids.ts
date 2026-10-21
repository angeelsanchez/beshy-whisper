/** Prefijo de los whispers optimistas que aún no tienen id real en la base de datos. */
export const TEMP_ENTRY_PREFIX = 'temp-';

export function createTemporaryEntryId(now: number = Date.now()): string {
  return `${TEMP_ENTRY_PREFIX}${now}`;
}

export function isTemporaryEntryId(id: string): boolean {
  return id.startsWith(TEMP_ENTRY_PREFIX);
}

/**
 * Ids que se pueden consultar en `likes`/`reposts`: sin vacíos ni optimistas
 * (`temp-…` no es un uuid y PostgREST responde 400).
 */
export function persistedEntryIds(ids: readonly (string | null | undefined)[]): string[] {
  return ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && !isTemporaryEntryId(id));
}
