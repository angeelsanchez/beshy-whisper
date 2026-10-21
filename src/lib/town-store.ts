import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { areMutualFollows } from '@/lib/mutual-follow';
import { getHiddenUserIds, isBlockedBetween } from '@/lib/user-safety';
import type { FocusKind } from '@/lib/focus-sessions';
import {
  DEFAULT_TOWN_SETTINGS,
  EMPTY_TOWN_INPUTS,
  OWNER_NOTES_LIMIT,
  PLAQUES_LIMIT,
  TOWN_KINDS,
  UNKNOWN_USER_NAME,
  deriveTown,
  parseLayout,
  userDisplayName,
  type TownInputs,
  type TownSettings,
  type TownSettingsUpdate,
  type TownView,
  type UserNameFields,
} from '@/lib/town';
import { getActivePlan } from '@/lib/entitlements';

/**
 * Acceso a datos del pueblo (solo servidor, service_role). Toda query filtra
 * por el usuario dueño (prevención IDOR). Lanza `TownStoreError` ante errores
 * de BD; las rutas lo convierten en 500 sin exponer el detalle.
 */

const UNIQUE_VIOLATION = '23505';
const SETTINGS_COLUMNS = 'user_id, name, paper_mode, rest_weekday, visits_enabled, base_district, base_district_changed_at, layout';

export class TownStoreError extends Error {}

interface DbError {
  readonly message: string;
  readonly code?: string;
}

function fail(context: string, error: DbError): never {
  logger.error(`Town store: ${context}`, { detail: error.message });
  throw new TownStoreError(context);
}

function isTownKind(value: unknown): value is FocusKind {
  return typeof value === 'string' && (TOWN_KINDS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Entradas derivadas
// ---------------------------------------------------------------------------

interface FocusTotalRow {
  readonly kind: string;
  readonly minutes: number | string;
  readonly last_closed_status: string | null;
}

async function getFocusTotals(userId: string): Promise<Pick<TownInputs, 'minutesByKind' | 'lastStatusByKind'>> {
  const { data, error } = await supabaseAdmin.rpc('town_focus_totals', { p_user_id: userId });
  if (error) fail('focus totals', error);
  const minutesByKind: Record<FocusKind, number> = { ...EMPTY_TOWN_INPUTS.minutesByKind };
  const lastStatusByKind: Partial<Record<FocusKind, 'finished' | 'abandoned'>> = {};
  for (const row of (data ?? []) as FocusTotalRow[]) {
    if (!isTownKind(row.kind)) continue;
    minutesByKind[row.kind] = Math.max(0, Number(row.minutes) || 0);
    if (row.last_closed_status === 'finished' || row.last_closed_status === 'abandoned') {
      lastStatusByKind[row.kind] = row.last_closed_status;
    }
  }
  return { minutesByKind, lastStatusByKind };
}

async function getFocusDays(userId: string): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc('town_focus_days', { p_user_id: userId });
  if (error) fail('focus days', error);
  return Math.max(0, Number(data) || 0);
}

async function countRows(table: 'frogs' | 'habit_logs', userId: string, doneOnly: boolean): Promise<number> {
  let query = supabaseAdmin.from(table).select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (doneOnly) query = query.eq('status', 'done');
  const { count, error } = await query;
  if (error) fail(`count ${table}`, error);
  return count ?? 0;
}

/** Todo lo real de lo que sale el pueblo. Nada lo declara el cliente. */
export async function getTownInputs(userId: string): Promise<TownInputs> {
  const [totals, focusDays, frogsEaten, habitCompletions] = await Promise.all([
    getFocusTotals(userId),
    getFocusDays(userId),
    countRows('frogs', userId, true),
    countRows('habit_logs', userId, false),
  ]);
  return { ...totals, focusDays, frogsEaten, habitCompletions };
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

interface SettingsRow {
  readonly user_id: string;
  readonly name: string | null;
  readonly paper_mode: boolean;
  readonly rest_weekday: number | null;
  readonly visits_enabled: boolean;
  readonly base_district: string | null;
  readonly base_district_changed_at: string | null;
  readonly layout: unknown;
}

export function mapSettingsRow(row: SettingsRow | null): TownSettings {
  if (!row) return DEFAULT_TOWN_SETTINGS;
  return {
    name: row.name,
    paperMode: row.paper_mode,
    restWeekday: row.rest_weekday,
    visitsEnabled: row.visits_enabled,
    baseDistrict: isTownKind(row.base_district) ? row.base_district : null,
    baseDistrictChangedAt: row.base_district_changed_at,
    layout: parseLayout(row.layout),
  };
}

export async function getTownSettings(userId: string): Promise<TownSettings> {
  const { data, error } = await supabaseAdmin.from('town_settings').select(SETTINGS_COLUMNS).eq('user_id', userId).maybeSingle();
  if (error) fail('get settings', error);
  return mapSettingsRow((data as SettingsRow | null) ?? null);
}

const UPDATE_COLUMNS: Readonly<Record<keyof TownSettingsUpdate, string>> = {
  name: 'name',
  paperMode: 'paper_mode',
  restWeekday: 'rest_weekday',
  visitsEnabled: 'visits_enabled',
  baseDistrict: 'base_district',
  baseDistrictChangedAt: 'base_district_changed_at',
  layout: 'layout',
};

/**
 * Las visitas nacen cerradas (privacidad por defecto), pero la columna `visits_enabled` tiene
 * DEFAULT true: si aún no hay fila, se siembra con las visitas cerradas antes de guardar otro
 * ajuste. `ignoreDuplicates` deja intactas las filas que ya existen.
 */
async function seedSettingsRow(userId: string, now: Date): Promise<void> {
  const { error } = await supabaseAdmin
    .from('town_settings')
    .upsert(
      { user_id: userId, visits_enabled: DEFAULT_TOWN_SETTINGS.visitsEnabled, updated_at: now.toISOString() },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
  if (error) fail('seed settings', error);
}

export async function saveTownSettings(userId: string, update: TownSettingsUpdate, now: Date): Promise<TownSettings> {
  if (update.visitsEnabled === undefined) await seedSettingsRow(userId, now);
  const row: Record<string, unknown> = { user_id: userId, updated_at: now.toISOString() };
  for (const [key, column] of Object.entries(UPDATE_COLUMNS) as [keyof TownSettingsUpdate, string][]) {
    if (update[key] !== undefined) row[column] = update[key];
  }
  const { data, error } = await supabaseAdmin
    .from('town_settings')
    .upsert(row, { onConflict: 'user_id' })
    .select(SETTINGS_COLUMNS)
    .single();
  if (error) fail('save settings', error);
  return mapSettingsRow(data as SettingsRow);
}

/** El pueblo completo del dueño. `settings` se pasa si ya se ha leído (visitas). */
export async function getTownView(userId: string, now: Date, settings?: TownSettings): Promise<TownView> {
  const [inputs, current, plan] = await Promise.all([
    getTownInputs(userId),
    settings ?? getTownSettings(userId),
    getActivePlan(userId),
  ]);
  return deriveTown({ inputs, settings: current, plan, now });
}

// ---------------------------------------------------------------------------
// Placas («¿qué has construido?»)
// ---------------------------------------------------------------------------

export interface TownPlaque {
  readonly id: string;
  readonly note: string;
  readonly minutes: number;
  readonly date: string;
}

export async function listPlaques(userId: string, kind: FocusKind): Promise<readonly TownPlaque[]> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select('id, note, valid_minutes, started_at')
    .eq('user_id', userId)
    .eq('kind', kind)
    .eq('status', 'finished')
    .not('note', 'is', null)
    .order('started_at', { ascending: false })
    .limit(PLAQUES_LIMIT);
  if (error) fail('list plaques', error);
  return ((data ?? []) as { id: string; note: string | null; valid_minutes: number; started_at: string }[]).flatMap((row) => {
    const note = (row.note ?? '').trim();
    return note === '' ? [] : [{ id: row.id, note, minutes: row.valid_minutes, date: row.started_at }];
  });
}

export interface FinishedSessionSummary {
  readonly kind: FocusKind;
  readonly validMinutes: number;
}

/** Sesión terminada del propio usuario (filtra por user_id: la de otro no existe para él). */
export async function getOwnFinishedSession(userId: string, sessionId: string): Promise<FinishedSessionSummary | null> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select('kind, valid_minutes, status')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) fail('get session', error);
  if (!data || data.status !== 'finished' || !isTownKind(data.kind)) return null;
  return { kind: data.kind, validMinutes: Number(data.valid_minutes) || 0 };
}

// ---------------------------------------------------------------------------
// Visitas
// ---------------------------------------------------------------------------

export type VisitDenial = 'self' | 'not_found' | 'not_mutual' | 'closed';

export type VisitAccess =
  | { readonly ok: true; readonly ownerName: string; readonly settings: TownSettings }
  | { readonly ok: false; readonly reason: VisitDenial };

async function getUserName(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from('users').select('id, alias, name').eq('id', userId).maybeSingle();
  if (error) fail('get user', error);
  if (!data) return null;
  return userDisplayName(data as UserNameFields);
}

/**
 * Puede `viewerId` visitar el pueblo de `ownerId`? Solo con follow mutuo,
 * sin bloqueo en ningún sentido (se responde como si no existiera) y con
 * las visitas abiertas y el pueblo visible (sin modo papel).
 */
export async function checkVisitAccess(viewerId: string, ownerId: string): Promise<VisitAccess> {
  if (viewerId === ownerId) return { ok: false, reason: 'self' };
  const [ownerName, blocked] = await Promise.all([getUserName(ownerId), isBlockedBetween(viewerId, ownerId)]);
  if (!ownerName || blocked) return { ok: false, reason: 'not_found' };
  if (!(await areMutualFollows(viewerId, ownerId))) return { ok: false, reason: 'not_mutual' };
  const settings = await getTownSettings(ownerId);
  if (!settings.visitsEnabled || settings.paperMode) return { ok: false, reason: 'closed' };
  return { ok: true, ownerName, settings };
}

export async function hasNoteToday(ownerId: string, authorId: string, date: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('town_visit_notes')
    .select('id')
    .eq('owner_id', ownerId)
    .eq('author_id', authorId)
    .eq('note_date', date)
    .maybeSingle();
  if (error) fail('check note', error);
  return Boolean(data);
}

export interface CreateVisitNoteInput {
  readonly ownerId: string;
  readonly authorId: string;
  readonly body: string;
  readonly date: string;
}

export interface VisitNote {
  readonly id: string;
  readonly body: string;
  readonly date: string;
  readonly createdAt: string;
  /** `name`: nombre visible del autor (nombre, o alias si no tiene), como en su perfil. */
  readonly author: { readonly id: string; readonly name: string };
}

interface NoteRow {
  readonly id: string;
  readonly author_id: string;
  readonly body: string;
  readonly note_date: string;
  readonly created_at: string;
}

const NOTE_COLUMNS = 'id, author_id, body, note_date, created_at';

export async function createVisitNote(input: CreateVisitNoteInput): Promise<{ readonly id: string } | 'exists'> {
  const { data, error } = await supabaseAdmin
    .from('town_visit_notes')
    .insert({ owner_id: input.ownerId, author_id: input.authorId, body: input.body, note_date: input.date })
    .select('id')
    .single();
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return 'exists';
    fail('create note', error);
  }
  return { id: (data as { id: string }).id };
}

async function getUserNames(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabaseAdmin.from('users').select('id, alias, name').in('id', [...ids]);
  if (error) fail('get user names', error);
  return new Map(((data ?? []) as ({ id: string } & UserNameFields)[]).map((u) => [u.id, userDisplayName(u)]));
}

/** Buzón del dueño, más recientes primero, sin notas de usuarios bloqueados en ningún sentido. */
export async function listOwnerNotes(ownerId: string): Promise<readonly VisitNote[]> {
  const { data, error } = await supabaseAdmin
    .from('town_visit_notes')
    .select(NOTE_COLUMNS)
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(OWNER_NOTES_LIMIT);
  if (error) fail('list notes', error);
  const hidden = await getHiddenUserIds(ownerId);
  const rows = ((data ?? []) as NoteRow[]).filter((row) => !hidden.has(row.author_id));
  const names = await getUserNames([...new Set(rows.map((row) => row.author_id))]);
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    date: row.note_date,
    createdAt: row.created_at,
    author: { id: row.author_id, name: names.get(row.author_id) ?? UNKNOWN_USER_NAME },
  }));
}

/** Solo el dueño del pueblo borra notas de su buzón. */
export async function deleteOwnerNote(ownerId: string, noteId: string): Promise<'deleted' | 'not_found' | 'forbidden'> {
  const { data, error } = await supabaseAdmin.from('town_visit_notes').select('id, owner_id').eq('id', noteId).maybeSingle();
  if (error) fail('get note', error);
  if (!data) return 'not_found';
  if (data.owner_id !== ownerId) return 'forbidden';
  const { error: deleteError } = await supabaseAdmin.from('town_visit_notes').delete().eq('id', noteId).eq('owner_id', ownerId);
  if (deleteError) fail('delete note', deleteError);
  return 'deleted';
}
