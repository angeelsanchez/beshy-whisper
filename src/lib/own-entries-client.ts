import type {
  OwnEntriesResponse,
  OwnEntryFranja,
  OwnEntryPreset,
} from '@/lib/own-entries';

export const OWN_ENTRIES_ENDPOINT = '/api/user/entries';

export interface OwnEntriesRequest<P extends OwnEntryPreset> {
  readonly fields: P;
  readonly from?: Date | string;
  /** Límite superior EXCLUSIVO. */
  readonly to?: Date | string;
  readonly franja?: OwnEntryFranja;
  readonly entryId?: string;
  readonly limit?: number;
  readonly signal?: AbortSignal;
}

export class OwnEntriesError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`GET ${OWN_ENTRIES_ENDPOINT} failed with ${status}`);
    this.name = 'OwnEntriesError';
    this.status = status;
  }
}

function toParam(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function buildOwnEntriesUrl<P extends OwnEntryPreset>(request: OwnEntriesRequest<P>): string {
  const params = new URLSearchParams({ fields: request.fields });
  if (request.from !== undefined) params.set('from', toParam(request.from));
  if (request.to !== undefined) params.set('to', toParam(request.to));
  if (request.franja) params.set('franja', request.franja);
  if (request.entryId) params.set('entryId', request.entryId);
  if (request.limit !== undefined) params.set('limit', String(request.limit));
  return `${OWN_ENTRIES_ENDPOINT}?${params.toString()}`;
}

/**
 * Whispers propios (privados incluidos) del usuario de la sesión. La anon key
 * ya no ve los privados: nunca leer "mis entries" con `supabase` en el cliente.
 */
export async function fetchOwnEntries<P extends OwnEntryPreset>(
  request: OwnEntriesRequest<P>,
): Promise<OwnEntriesResponse<P>> {
  const res = await fetch(buildOwnEntriesUrl(request), { signal: request.signal, cache: 'no-store' });
  if (!res.ok) throw new OwnEntriesError(res.status);
  const body = (await res.json()) as Partial<OwnEntriesResponse<P>>;
  return {
    entries: Array.isArray(body.entries) ? body.entries : [],
    windowStart: typeof body.windowStart === 'string' ? body.windowStart : null,
  };
}
