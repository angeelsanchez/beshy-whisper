import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import type { FocusKind } from '@/lib/focus-sessions';
import { TOWN_KINDS, type TownLock, type TownView } from '@/lib/town';
import { TownStoreError } from '@/lib/town-store';
import {
  buildDistrictPieces,
  toVisitorPieces,
  withNotes,
  type DistrictPieces,
  type PieceSourceRow,
} from '@/lib/town-pieces';

/**
 * Lectura de piezas (solo servidor, service_role). Se derivan de las filas de
 * `focus_sessions` del dueño del pueblo, filtrando siempre por su user_id.
 */

/** Filas leídas por barrio; las que pasen de aquí solo cuentan para la manzana. */
export const PIECES_SCAN_LIMIT = 1000;
const PIECE_COLUMNS = 'id, kind, status, planned_minutes, valid_minutes, started_at, ended_at, paused_ms';
const CLOSED_STATUSES = ['finished', 'abandoned'];

export type PiecesAudience = 'owner' | 'visitor';

export interface ListPiecesInput {
  readonly ownerId: string;
  /** Pueblo ya derivado del dueño: de él salen los barrios bloqueados por el plan. */
  readonly town: TownView;
  readonly district?: FocusKind;
  readonly audience: PiecesAudience;
}

function fail(context: string, error: { readonly message: string }): never {
  logger.error(`Town pieces: ${context}`, { detail: error.message });
  throw new TownStoreError(context);
}

function lockOf(town: TownView, kind: FocusKind): TownLock {
  return town.districts.find((d) => d.kind === kind)?.lock ?? null;
}

async function readDistrict(ownerId: string, kind: FocusKind, town: TownView): Promise<DistrictPieces> {
  const { data, error, count } = await supabaseAdmin
    .from('focus_sessions')
    .select(PIECE_COLUMNS, { count: 'exact' })
    .eq('user_id', ownerId)
    .eq('kind', kind)
    .in('status', CLOSED_STATUSES)
    .order('started_at', { ascending: false })
    .limit(PIECES_SCAN_LIMIT);
  if (error) fail('list sessions', error);
  const rows = (data ?? []) as PieceSourceRow[];
  return buildDistrictPieces({ kind, lock: lockOf(town, kind), rows, unscanned: Math.max(0, (count ?? rows.length) - rows.length) });
}

async function notedIds(ownerId: string, ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select('id, note')
    .eq('user_id', ownerId)
    .in('id', [...ids])
    .not('note', 'is', null);
  if (error) fail('list notes', error);
  return new Set(((data ?? []) as { id: string; note: string | null }[]).filter((r) => (r.note ?? '').trim() !== '').map((r) => r.id));
}

/**
 * Piezas por barrio. El dueño ve también cuántas guarda un barrio que su
 * plan aún no muestra y qué piezas tienen placa; un visitante solo ve los
 * barrios visibles, sin minutos ni placas.
 */
export async function listDistrictPieces({ ownerId, town, district, audience }: ListPiecesInput): Promise<DistrictPieces[]> {
  const requested = district ? [district] : [...TOWN_KINDS];
  const kinds = audience === 'visitor' ? requested.filter((kind) => lockOf(town, kind) === null) : requested;
  const districts = await Promise.all(kinds.map((kind) => readDistrict(ownerId, kind, town)));
  if (audience === 'visitor') return toVisitorPieces(districts);
  const noted = await notedIds(ownerId, districts.flatMap((d) => d.pieces.map((p) => p.id)));
  return withNotes(districts, noted);
}
