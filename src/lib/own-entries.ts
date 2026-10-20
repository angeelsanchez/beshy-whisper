import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { clampFromDate } from '@/lib/entitlements';
import { logger } from '@/lib/logger';
import { UUID_REGEX } from '@/lib/constants';

/**
 * Lectura de los whispers PROPIOS del usuario de la sesión, privados incluidos.
 *
 * Tras el RLS hardening la anon key solo ve entries con is_private=false (y
 * nunca `ip`), y objectives/entry_habit_snapshots solo de entries públicos.
 * Toda lectura de "mis whispers" desde el navegador (perfil propio, racha,
 * calendario, estadísticas, On This Day, estado del día) pasa por
 * GET /api/user/entries, que usa esta función con supabaseAdmin filtrando
 * siempre por el user_id de la sesión. Columnas explícitas: `ip` nunca sale.
 *
 * El cliente (`@/lib/own-entries-client`) solo importa tipos de este módulo.
 */

export const OWN_ENTRY_PRESETS = ['list', 'activity', 'dates', 'memories'] as const;
export type OwnEntryPreset = (typeof OWN_ENTRY_PRESETS)[number];

export const OWN_ENTRY_FRANJAS = ['DIA', 'NOCHE', 'SEMANA'] as const;
export type OwnEntryFranja = (typeof OWN_ENTRY_FRANJAS)[number];

export const OWN_ENTRIES_MAX_LIMIT = 1000;
/** Lote de entry_ids por consulta de objetivos: mantiene la URL de PostgREST por debajo de ~4 KB. */
export const OBJECTIVES_ENTRY_CHUNK_SIZE = 100;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isoDateSchema = z
  .union([z.string().regex(DATE_ONLY_REGEX), z.string().datetime({ offset: true })])
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: 'Fecha inválida' });

export const ownEntriesQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    /** Límite superior EXCLUSIVO (fecha < to). */
    to: isoDateSchema.optional(),
    franja: z.enum(OWN_ENTRY_FRANJAS).optional(),
    /** Un único entry propio (p. ej. objetivos de un whisper privado en el perfil). */
    entryId: z.string().regex(UUID_REGEX).optional(),
    fields: z.enum(OWN_ENTRY_PRESETS).default('list'),
    limit: z.coerce.number().int().min(1).max(OWN_ENTRIES_MAX_LIMIT).default(OWN_ENTRIES_MAX_LIMIT),
  })
  .strict()
  .refine((q) => !q.from || !q.to || Date.parse(q.from) < Date.parse(q.to), {
    message: '`from` debe ser anterior a `to`',
    path: ['to'],
  });

export type OwnEntriesQuery = z.infer<typeof ownEntriesQuerySchema>;

interface OwnEntryBase {
  readonly id: string;
  readonly fecha: string;
  readonly franja: OwnEntryFranja;
}

export interface OwnListObjective {
  readonly id: string;
  readonly entry_id: string;
  readonly text: string;
  readonly done: boolean;
}

export interface OwnActivityObjective {
  readonly id: string;
  readonly entry_id: string;
  readonly done: boolean;
  readonly created_at: string;
}

export interface OwnListEntry extends OwnEntryBase {
  readonly mensaje: string;
  readonly is_private: boolean | null;
  readonly mood: string | null;
  readonly edited: boolean | null;
  readonly objectives: readonly OwnListObjective[];
}

export interface OwnActivityEntry extends OwnEntryBase {
  readonly mood: string | null;
  readonly objectives: readonly OwnActivityObjective[];
}

export type OwnDatesEntry = OwnEntryBase;

export interface OwnMemoryEntry extends OwnEntryBase {
  readonly mensaje: string;
  readonly mood: string | null;
}

export interface OwnEntriesByPreset {
  readonly list: OwnListEntry;
  readonly activity: OwnActivityEntry;
  readonly dates: OwnDatesEntry;
  readonly memories: OwnMemoryEntry;
}

export interface OwnEntriesResponse<P extends OwnEntryPreset> {
  readonly entries: readonly OwnEntriesByPreset[P][];
  /** Primer día visible por plan (solo preset `activity`); null = sin recorte. */
  readonly windowStart: string | null;
}

const PRESET_COLUMNS: Readonly<Record<OwnEntryPreset, string>> = {
  list: 'id, mensaje, fecha, franja, is_private, mood, edited',
  activity: 'id, fecha, franja, mood',
  dates: 'id, fecha, franja',
  memories: 'id, mensaje, fecha, franja, mood',
};

const PRESET_OBJECTIVE_COLUMNS: Readonly<Partial<Record<OwnEntryPreset, string>>> = {
  list: 'id, entry_id, text, done',
  activity: 'id, entry_id, done, created_at',
};

/** Los recuerdos se leen día a día y se muestran en orden cronológico; el resto, lo más reciente primero. */
const PRESET_ASCENDING: Readonly<Record<OwnEntryPreset, boolean>> = {
  list: false,
  activity: false,
  dates: false,
  memories: true,
};

/**
 * Solo `activity` alimenta las estadísticas (30 días / 12 meses / histórico
 * según plan). La racha y el calendario (`dates`) son gratis siempre
 * (docs/PLAN_PRODUCTO_V2.md §2): no se recortan.
 */
export function presetUsesStatsWindow(preset: OwnEntryPreset): boolean {
  return preset === 'activity';
}

export function resolveFromDate(query: OwnEntriesQuery, windowStart: string | null): string | undefined {
  return presetUsesStatsWindow(query.fields) ? clampFromDate(query.from, windowStart) : query.from;
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

type Row = Record<string, unknown>;

async function fetchObjectivesByEntry(
  userId: string,
  entryIds: readonly string[],
  columns: string,
): Promise<Map<string, Row[]>> {
  const byEntry = new Map<string, Row[]>();
  if (entryIds.length === 0) return byEntry;

  const results = await Promise.all(
    chunk(entryIds, OBJECTIVES_ENTRY_CHUNK_SIZE).map((ids) =>
      supabaseAdmin
        .from('objectives')
        .select(columns)
        .eq('user_id', userId)
        .in('entry_id', ids)
        .order('created_at', { ascending: true }),
    ),
  );

  for (const { data, error } of results) {
    if (error) {
      logger.error('Error fetching own objectives', { detail: error.message });
      continue;
    }
    for (const row of (data ?? []) as unknown as Row[]) {
      const entryId = String(row.entry_id);
      const list = byEntry.get(entryId) ?? [];
      list.push(row);
      byEntry.set(entryId, list);
    }
  }
  return byEntry;
}

export interface FetchOwnEntriesInput {
  readonly userId: string;
  readonly query: OwnEntriesQuery;
  readonly windowStart: string | null;
}

export type FetchOwnEntriesResult =
  | { readonly ok: true; readonly entries: readonly Row[] }
  | { readonly ok: false };

export async function fetchOwnEntries({ userId, query, windowStart }: FetchOwnEntriesInput): Promise<FetchOwnEntriesResult> {
  const from = resolveFromDate(query, windowStart);

  let builder = supabaseAdmin
    .from('entries')
    .select(PRESET_COLUMNS[query.fields])
    .eq('user_id', userId)
    .eq('guest', false);
  if (from) builder = builder.gte('fecha', from);
  if (query.to) builder = builder.lt('fecha', query.to);
  if (query.franja) builder = builder.eq('franja', query.franja);
  if (query.entryId) builder = builder.eq('id', query.entryId);

  const { data, error } = await builder
    .order('fecha', { ascending: PRESET_ASCENDING[query.fields] })
    .limit(query.limit);

  if (error) {
    logger.error('Error fetching own entries', { detail: error.message, preset: query.fields });
    return { ok: false };
  }

  const entries = (data ?? []) as unknown as Row[];
  const objectiveColumns = PRESET_OBJECTIVE_COLUMNS[query.fields];
  if (!objectiveColumns) return { ok: true, entries };

  const objectivesByEntry = await fetchObjectivesByEntry(
    userId,
    entries.map((entry) => String(entry.id)),
    objectiveColumns,
  );
  return {
    ok: true,
    entries: entries.map((entry) => ({ ...entry, objectives: objectivesByEntry.get(String(entry.id)) ?? [] })),
  };
}
