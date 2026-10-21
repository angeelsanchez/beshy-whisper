import type { FocusKind } from '@/lib/focus-sessions';
import type { TownGrowth, TownSettingsPatch, TownView, VisitorTown } from '@/lib/town';
import type { TownPlaque, VisitNote } from '@/lib/town-store';
import type { DistrictPieces } from '@/lib/town-pieces';
import { getUpgradeMessage, isUpgradeRequiredBody } from '@/lib/upgrade';

export interface TownApiResult<T> {
  readonly ok: boolean;
  readonly status: number;
  readonly data: T | null;
  readonly error: string | null;
  readonly upgradeRequired: boolean;
}

const OFFLINE_ERROR = 'Sin conexión';
const GENERIC_ERROR = 'No se pudo completar';

async function request<T>(url: string, init?: RequestInit): Promise<TownApiResult<T>> {
  try {
    const res = await fetch(url, { cache: 'no-store', ...init });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, status: res.status, data: json as T, error: null, upgradeRequired: false };
    const upgradeRequired = isUpgradeRequiredBody(json);
    const error = upgradeRequired ? getUpgradeMessage(json) : readError(json);
    return { ok: false, status: res.status, data: null, error, upgradeRequired };
  } catch {
    return { ok: false, status: 0, data: null, error: OFFLINE_ERROR, upgradeRequired: false };
  }
}

function readError(json: unknown): string {
  if (json && typeof json === 'object' && 'error' in json && typeof json.error === 'string') return json.error;
  return GENERIC_ERROR;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export function fetchTown(): Promise<TownApiResult<{ readonly town: TownView }>> {
  return request('/api/town');
}

export function patchTownSettings(patch: TownSettingsPatch): Promise<TownApiResult<{ readonly town: TownView }>> {
  return request('/api/town/settings', jsonInit('PATCH', patch));
}

export function fetchPlaques(kind: FocusKind): Promise<TownApiResult<{ readonly plaques: readonly TownPlaque[] }>> {
  return request(`/api/town/plaques?kind=${encodeURIComponent(kind)}`);
}

export function fetchGrowth(sessionId: string): Promise<TownApiResult<{ readonly growth: TownGrowth }>> {
  return request(`/api/town/growth?sessionId=${encodeURIComponent(sessionId)}`);
}

export function fetchPieces(): Promise<TownApiResult<{ readonly districts: readonly DistrictPieces[] }>> {
  return request('/api/town/pieces');
}

export function fetchVisitPieces(userId: string): Promise<TownApiResult<{ readonly districts: readonly DistrictPieces[] }>> {
  return request(`/api/town/${encodeURIComponent(userId)}/pieces`);
}

export function fetchOwnNotes(): Promise<TownApiResult<{ readonly notes: readonly VisitNote[] }>> {
  return request('/api/town/notes');
}

export function deleteOwnNote(noteId: string): Promise<TownApiResult<{ readonly ok: boolean }>> {
  return request(`/api/town/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' });
}

export function fetchVisit(userId: string): Promise<TownApiResult<{ readonly town: VisitorTown }>> {
  return request(`/api/town/${encodeURIComponent(userId)}`);
}

export function postVisitNote(userId: string, body: string): Promise<TownApiResult<{ readonly note: { readonly id: string } }>> {
  return request(`/api/town/${encodeURIComponent(userId)}/notes`, jsonInit('POST', { body }));
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });

export function formatTownDate(value: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return DATE_FORMAT.format(date);
}
