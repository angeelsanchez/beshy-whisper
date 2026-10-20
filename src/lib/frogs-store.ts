import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import type { FrogBarrier } from '@/data/frog-templates';
import {
  MAX_FROG_STEPS,
  computeChildDepth,
  mapFrogRow,
  type Frog,
  type FrogRow,
  type FrogStatusPatch,
  type FrogStepRow,
} from '@/lib/frogs';

/**
 * Acceso a datos de los sapos (solo servidor, service_role). Cada función
 * filtra por `user_id` para que la propiedad se compruebe en la propia query
 * (prevención IDOR). Lanza `FrogStoreError` ante errores de BD; las rutas lo
 * convierten en 500 sin exponer el detalle.
 */

const UNIQUE_VIOLATION = '23505';
const FROG_COLUMNS = 'id, user_id, frog_date, title, first_step, barrier, status, first_step_done_at, done_at, feeling, created_at';
const STEP_COLUMNS = 'id, frog_id, parent_id, depth, text, done, position';

export class FrogStoreError extends Error {}

interface DbError {
  readonly message: string;
  readonly code?: string;
}

function fail(context: string, error: DbError): never {
  logger.error(`Frog store: ${context}`, { detail: error.message });
  throw new FrogStoreError(context);
}

export async function getOwnedFrog(userId: string, frogId: string): Promise<FrogRow | null> {
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .select(FROG_COLUMNS)
    .eq('id', frogId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) fail('get frog', error);
  return (data as FrogRow | null) ?? null;
}

export async function getFrogStepRows(frogIds: ReadonlyArray<string>): Promise<ReadonlyArray<FrogStepRow>> {
  if (frogIds.length === 0) return [];
  const { data, error } = await supabaseAdmin
    .from('frog_steps')
    .select(STEP_COLUMNS)
    .in('frog_id', [...frogIds])
    .order('position', { ascending: true });
  if (error) fail('get steps', error);
  return (data as FrogStepRow[] | null) ?? [];
}

export async function getFrogsByDates(userId: string, dates: ReadonlyArray<string>): Promise<ReadonlyArray<Frog>> {
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .select(FROG_COLUMNS)
    .eq('user_id', userId)
    .in('frog_date', [...dates]);
  if (error) fail('get frogs by date', error);
  const rows = (data as FrogRow[] | null) ?? [];
  const steps = await getFrogStepRows(rows.map((r) => r.id));
  return rows.map((row) => mapFrogRow(row, steps.filter((s) => s.frog_id === row.id)));
}

export async function getFrogWithSteps(row: FrogRow): Promise<Frog> {
  return mapFrogRow(row, await getFrogStepRows([row.id]));
}

export interface CreateFrogInput {
  readonly userId: string;
  readonly date: string;
  readonly title: string;
  readonly firstStep: string;
  readonly barrier: FrogBarrier | null;
}

export async function createFrog(input: CreateFrogInput): Promise<Frog | 'exists'> {
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .insert({
      user_id: input.userId,
      frog_date: input.date,
      title: input.title,
      first_step: input.firstStep,
      barrier: input.barrier,
    })
    .select(FROG_COLUMNS)
    .single();
  if (error?.code === UNIQUE_VIOLATION) return 'exists';
  if (error) fail('create frog', error);
  return mapFrogRow(data as FrogRow);
}

export interface FrogUpdate {
  readonly title?: string;
  readonly first_step?: string;
  readonly barrier?: FrogBarrier | null;
  readonly feeling?: string | null;
}

export async function updateFrog(
  userId: string,
  frogId: string,
  patch: FrogUpdate & Partial<FrogStatusPatch>
): Promise<FrogRow> {
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', frogId)
    .eq('user_id', userId)
    .select(FROG_COLUMNS)
    .single();
  if (error) fail('update frog', error);
  return data as FrogRow;
}

export async function deleteFrog(userId: string, frogId: string): Promise<void> {
  const { error } = await supabaseAdmin.from('frogs').delete().eq('id', frogId).eq('user_id', userId);
  if (error) fail('delete frog', error);
}

export type AddStepsResult = 'parent_not_found' | 'too_deep' | 'too_many' | ReadonlyArray<FrogStepRow>;

export interface AddStepsInput {
  readonly userId: string;
  readonly frogId: string;
  readonly parentId: string | null;
  readonly texts: ReadonlyArray<string>;
}

export async function addFrogSteps(input: AddStepsInput): Promise<AddStepsResult> {
  const existing = await getFrogStepRows([input.frogId]);
  if (existing.length + input.texts.length > MAX_FROG_STEPS) return 'too_many';

  const parent = input.parentId ? existing.find((s) => s.id === input.parentId) : null;
  if (input.parentId && !parent) return 'parent_not_found';

  const depth = computeChildDepth(parent ? parent.depth : null);
  if (!depth.ok) return 'too_deep';

  const nextPosition = existing.reduce((max, s) => Math.max(max, s.position), -1) + 1;
  const rows = input.texts.map((text, index) => ({
    frog_id: input.frogId,
    user_id: input.userId,
    parent_id: input.parentId,
    depth: depth.depth,
    text,
    position: nextPosition + index,
  }));

  const { data, error } = await supabaseAdmin.from('frog_steps').insert(rows).select(STEP_COLUMNS);
  if (error) fail('add steps', error);
  return (data as FrogStepRow[] | null) ?? [];
}

export interface UpdateStepInput {
  readonly userId: string;
  readonly frogId: string;
  readonly stepId: string;
  readonly text?: string;
  readonly done?: boolean;
}

export async function updateFrogStep(input: UpdateStepInput): Promise<FrogStepRow | null> {
  const patch: Record<string, unknown> = {};
  if (input.text !== undefined) patch.text = input.text;
  if (input.done !== undefined) {
    patch.done = input.done;
    patch.done_at = input.done ? new Date().toISOString() : null;
  }
  const { data, error } = await supabaseAdmin
    .from('frog_steps')
    .update(patch)
    .eq('id', input.stepId)
    .eq('frog_id', input.frogId)
    .eq('user_id', input.userId)
    .select(STEP_COLUMNS)
    .maybeSingle();
  if (error) fail('update step', error);
  return (data as FrogStepRow | null) ?? null;
}

export async function deleteFrogStep(userId: string, frogId: string, stepId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('frog_steps')
    .delete()
    .eq('id', stepId)
    .eq('frog_id', frogId)
    .eq('user_id', userId)
    .select('id');
  if (error) fail('delete step', error);
  return Array.isArray(data) && data.length > 0;
}

export interface HistoryQuery {
  readonly userId: string;
  readonly before: string;
  readonly limit: number;
}

export async function listFrogHistory(query: HistoryQuery): Promise<ReadonlyArray<Frog>> {
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .select(FROG_COLUMNS)
    .eq('user_id', query.userId)
    .lt('frog_date', query.before)
    .order('frog_date', { ascending: false })
    .limit(query.limit);
  if (error) fail('list history', error);
  return ((data as FrogRow[] | null) ?? []).map((row) => mapFrogRow(row));
}

export async function listFrogsInRange(userId: string, start: string, end: string): Promise<ReadonlyArray<FrogRow>> {
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .select(FROG_COLUMNS)
    .eq('user_id', userId)
    .gte('frog_date', start)
    .lte('frog_date', end);
  if (error) fail('list range', error);
  return (data as FrogRow[] | null) ?? [];
}

// ── Recordatorio matinal ────────────────────────────────────────────────────

export interface FrogSettingsRow {
  readonly user_id: string;
  readonly nudge_enabled: boolean;
  readonly nudge_time: string | null;
  readonly last_nudged_on: string | null;
}

const SETTINGS_COLUMNS = 'user_id, nudge_enabled, nudge_time, last_nudged_on';

export async function getFrogSettings(userId: string): Promise<FrogSettingsRow | null> {
  const { data, error } = await supabaseAdmin
    .from('frog_settings')
    .select(SETTINGS_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) fail('get settings', error);
  return (data as FrogSettingsRow | null) ?? null;
}

export async function saveFrogSettings(userId: string, enabled: boolean, time: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('frog_settings')
    .upsert(
      { user_id: userId, nudge_enabled: enabled, nudge_time: time, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    );
  if (error) fail('save settings', error);
}

export async function listEnabledNudgeSettings(): Promise<ReadonlyArray<FrogSettingsRow>> {
  const { data, error } = await supabaseAdmin
    .from('frog_settings')
    .select(SETTINGS_COLUMNS)
    .eq('nudge_enabled', true);
  if (error) fail('list nudge settings', error);
  return (data as FrogSettingsRow[] | null) ?? [];
}

/**
 * Compare-and-swap sobre `last_nudged_on`: solo una ejecución concurrente del
 * cron consigue reclamar el aviso del día para cada usuario.
 */
export async function claimNudge(userId: string, today: string, previous: string | null): Promise<boolean> {
  const base = supabaseAdmin.from('frog_settings').update({ last_nudged_on: today }).eq('user_id', userId);
  const guarded = previous === null ? base.is('last_nudged_on', null) : base.eq('last_nudged_on', previous);
  const { data, error } = await guarded.select('user_id');
  if (error) fail('claim nudge', error);
  return Array.isArray(data) && data.length > 0;
}

export async function releaseNudge(userId: string, previous: string | null): Promise<void> {
  const { error } = await supabaseAdmin.from('frog_settings').update({ last_nudged_on: previous }).eq('user_id', userId);
  if (error) fail('release nudge', error);
}

export async function getFrogsForUsersOnDate(
  userIds: ReadonlyArray<string>,
  date: string
): Promise<ReadonlyMap<string, FrogRow>> {
  if (userIds.length === 0) return new Map();
  const { data, error } = await supabaseAdmin
    .from('frogs')
    .select(FROG_COLUMNS)
    .in('user_id', [...userIds])
    .eq('frog_date', date);
  if (error) fail('get frogs for users', error);
  return new Map(((data as FrogRow[] | null) ?? []).map((row) => [row.user_id, row]));
}

// ── Sapo compartido ─────────────────────────────────────────────────────────

export interface FrogShareRow {
  readonly id: string;
  readonly owner_id: string;
  readonly partner_id: string;
  readonly status: 'pending' | 'accepted';
  readonly owner_shares_content: boolean;
  readonly partner_shares_content: boolean;
}

const SHARE_COLUMNS = 'id, owner_id, partner_id, status, owner_shares_content, partner_shares_content';

export async function getShareForUser(userId: string): Promise<FrogShareRow | null> {
  const [asOwner, asPartner] = await Promise.all([
    supabaseAdmin.from('frog_shares').select(SHARE_COLUMNS).eq('owner_id', userId).maybeSingle(),
    supabaseAdmin.from('frog_shares').select(SHARE_COLUMNS).eq('partner_id', userId).maybeSingle(),
  ]);
  if (asOwner.error) fail('get share (owner)', asOwner.error);
  if (asPartner.error) fail('get share (partner)', asPartner.error);
  return ((asOwner.data ?? asPartner.data) as FrogShareRow | null) ?? null;
}

/** Partner de hábito = vínculo `habit_links` aceptado entre ambos, en cualquier dirección. */
export async function areHabitPartners(userA: string, userB: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('habit_links')
    .select('id')
    .in('requester_id', [userA, userB])
    .in('responder_id', [userA, userB])
    .eq('status', 'accepted')
    .limit(1);
  if (error) fail('check partners', error);
  return Array.isArray(data) && data.length > 0;
}

export interface PartnerSummary {
  readonly id: string;
  readonly name: string;
}

interface PartnerLinkRow {
  readonly requester_id: string;
  readonly responder_id: string;
}

interface UserNameRow {
  readonly id: string;
  readonly name: string | null;
  readonly alias: string | null;
}

function displayName(row: UserNameRow | undefined): string {
  return row?.name || row?.alias || 'Tu partner';
}

export async function getPartnerSummaries(userIds: ReadonlyArray<string>): Promise<ReadonlyArray<PartnerSummary>> {
  if (userIds.length === 0) return [];
  const { data, error } = await supabaseAdmin.from('users').select('id, name, alias').in('id', [...userIds]);
  if (error) fail('get user names', error);
  const rows = (data as UserNameRow[] | null) ?? [];
  return userIds.map((id) => ({ id, name: displayName(rows.find((r) => r.id === id)) }));
}

export async function listHabitPartners(userId: string): Promise<ReadonlyArray<PartnerSummary>> {
  const [asRequester, asResponder] = await Promise.all([
    supabaseAdmin.from('habit_links').select('requester_id, responder_id').eq('requester_id', userId).eq('status', 'accepted'),
    supabaseAdmin.from('habit_links').select('requester_id, responder_id').eq('responder_id', userId).eq('status', 'accepted'),
  ]);
  if (asRequester.error) fail('list partners (requester)', asRequester.error);
  if (asResponder.error) fail('list partners (responder)', asResponder.error);
  const links = [...((asRequester.data as PartnerLinkRow[] | null) ?? []), ...((asResponder.data as PartnerLinkRow[] | null) ?? [])];
  const ids = [...new Set(links.map((l) => (l.requester_id === userId ? l.responder_id : l.requester_id)))];
  return getPartnerSummaries(ids);
}

export async function createShare(ownerId: string, partnerId: string): Promise<FrogShareRow | 'exists'> {
  const { data, error } = await supabaseAdmin
    .from('frog_shares')
    .insert({ owner_id: ownerId, partner_id: partnerId })
    .select(SHARE_COLUMNS)
    .single();
  if (error?.code === UNIQUE_VIOLATION) return 'exists';
  if (error) fail('create share', error);
  return data as FrogShareRow;
}

export async function updateShare(shareId: string, patch: Partial<Omit<FrogShareRow, 'id' | 'owner_id' | 'partner_id'>> & { responded_at?: string }): Promise<FrogShareRow> {
  const { data, error } = await supabaseAdmin.from('frog_shares').update(patch).eq('id', shareId).select(SHARE_COLUMNS).single();
  if (error) fail('update share', error);
  return data as FrogShareRow;
}

export async function deleteShare(shareId: string): Promise<void> {
  const { error } = await supabaseAdmin.from('frog_shares').delete().eq('id', shareId);
  if (error) fail('delete share', error);
}
