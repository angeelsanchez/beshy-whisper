import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';

export const FOCUS_KINDS = ['lectura', 'estudio', 'trabajo', 'creacion', 'otro'] as const;
export type FocusKind = (typeof FOCUS_KINDS)[number];
export type FocusStatus = 'running' | 'paused' | 'finished' | 'abandoned';

export const FOCUS_MAX_PLANNED_MINUTES = 240;
export const FOCUS_GRACE_MINUTES = 5;
/** Sesión libre (sin cuenta atrás): tope por sesión para que olvidarse el timer no cuente horas. */
export const FOCUS_FREE_SESSION_MAX_MINUTES = 180;
/** Tope diario de construcción (PLAN_PRODUCTO_V2 §2): más horas no dan más pueblo. */
export const FOCUS_DAILY_CAP_MINUTES = 240;
export const FOCUS_NOTE_MAX_LENGTH = 280;
export const FOCUS_HISTORY_DAYS = 7;
export const FOCUS_HISTORY_SESSIONS_LIMIT = 50;
/** Una sesión abierta más de esto se da por terminada al volver a consultarla. */
export const FOCUS_STALE_SESSION_MS = 12 * 60 * 60 * 1000;

const MS_PER_MINUTE = 60_000;
const OPEN_STATUSES: readonly FocusStatus[] = ['running', 'paused'];
const UNIQUE_VIOLATION = '23505';
const SESSION_COLUMNS =
  'id, user_id, kind, planned_minutes, started_at, paused_ms, paused_at, status, ended_at, valid_minutes, note, habit_id';

export const startFocusSessionSchema = z.object({
  kind: z.enum(FOCUS_KINDS),
  plannedMinutes: z.number().int().min(1).max(FOCUS_MAX_PLANNED_MINUTES).nullable(),
  habitId: z.string().uuid().nullable().optional(),
}).strict();

const noteSchema = z.string().trim().max(FOCUS_NOTE_MAX_LENGTH);

export const updateFocusSessionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('pause') }).strict(),
  z.object({ action: z.literal('resume') }).strict(),
  z.object({ action: z.literal('abandon') }).strict(),
  z.object({ action: z.literal('finish'), note: noteSchema.optional() }).strict(),
  z.object({ action: z.literal('note'), note: noteSchema }).strict(),
]);

export type UpdateFocusSessionInput = z.infer<typeof updateFocusSessionSchema>;

export interface FocusSessionRow {
  readonly id: string;
  readonly user_id: string;
  readonly kind: FocusKind;
  readonly planned_minutes: number | null;
  readonly started_at: string;
  readonly paused_ms: number;
  readonly paused_at: string | null;
  readonly status: FocusStatus;
  readonly ended_at: string | null;
  readonly valid_minutes: number;
  readonly note: string | null;
  readonly habit_id: string | null;
}

export interface FocusSessionView {
  readonly id: string;
  readonly kind: FocusKind;
  readonly plannedMinutes: number | null;
  readonly startedAt: string;
  readonly pausedMs: number;
  readonly pausedAt: string | null;
  readonly status: FocusStatus;
  readonly endedAt: string | null;
  readonly validMinutes: number;
  readonly note: string | null;
  readonly habitId: string | null;
}

export interface FocusDayTotal {
  readonly date: string;
  readonly minutes: number;
}

export interface FocusHistory {
  readonly open: FocusSessionView | null;
  readonly todayMinutes: number;
  readonly dailyCapMinutes: number;
  readonly days: readonly FocusDayTotal[];
  readonly sessions: readonly FocusSessionView[];
  readonly serverNow: string;
}

export type FocusFailure = 'not_found' | 'forbidden' | 'conflict' | 'invalid_habit' | 'db_error';

export type FocusResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: FocusFailure; readonly open?: FocusSessionView };

const FAILURE_RESPONSES: Readonly<Record<FocusFailure, { readonly status: number; readonly error: string }>> = {
  not_found: { status: 404, error: 'Sesión no encontrada' },
  forbidden: { status: 403, error: 'No tienes permiso' },
  conflict: { status: 409, error: 'La sesión ha cambiado de estado' },
  invalid_habit: { status: 400, error: 'El hábito debe ser tuyo, estar activo y ser de tipo tiempo' },
  db_error: { status: 500, error: 'Error interno' },
};

export function focusFailureResponse(code: FocusFailure): { readonly status: number; readonly error: string } {
  return FAILURE_RESPONSES[code];
}

export function toFocusSessionView(row: FocusSessionRow): FocusSessionView {
  return {
    id: row.id,
    kind: row.kind,
    plannedMinutes: row.planned_minutes,
    startedAt: row.started_at,
    pausedMs: Number(row.paused_ms),
    pausedAt: row.paused_at,
    status: row.status,
    endedAt: row.ended_at,
    validMinutes: row.valid_minutes,
    note: row.note,
    habitId: row.habit_id,
  };
}

/** Milisegundos de foco efectivo (sin pausas) hasta `now` o hasta el final de la sesión. */
export function activeElapsedMs(row: FocusSessionRow, now: Date): number {
  const end = row.ended_at ? new Date(row.ended_at).getTime() : now.getTime();
  const currentPause = row.status === 'paused' && row.paused_at
    ? end - new Date(row.paused_at).getTime()
    : 0;
  const active = end - new Date(row.started_at).getTime() - Number(row.paused_ms) - currentPause;
  return Math.max(0, active);
}

export function sessionMinuteLimit(plannedMinutes: number | null): number {
  return plannedMinutes === null ? FOCUS_FREE_SESSION_MAX_MINUTES : plannedMinutes + FOCUS_GRACE_MINUTES;
}

export interface ValidMinutesInput {
  readonly activeMs: number;
  readonly plannedMinutes: number | null;
  readonly alreadyTodayMinutes: number;
}

export function computeValidMinutes({ activeMs, plannedMinutes, alreadyTodayMinutes }: ValidMinutesInput): number {
  const elapsed = Math.floor(Math.max(0, activeMs) / MS_PER_MINUTE);
  const remainingToday = Math.max(0, FOCUS_DAILY_CAP_MINUTES - alreadyTodayMinutes);
  return Math.min(elapsed, sessionMinuteLimit(plannedMinutes), remainingToday);
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function localDayBounds(date: Date): { readonly start: Date; readonly end: Date } {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return { start, end };
}

/** Totales de los últimos `days` días (hoy primero), contando solo sesiones terminadas. */
export function buildDailyTotals(rows: readonly FocusSessionRow[], now: Date, days: number): FocusDayTotal[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.status !== 'finished') continue;
    const key = localDateKey(new Date(row.started_at));
    totals.set(key, (totals.get(key) ?? 0) + row.valid_minutes);
  }
  return Array.from({ length: days }, (_, offset) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = localDateKey(day);
    return { date: key, minutes: totals.get(key) ?? 0 };
  });
}

async function sumFinishedMinutesForDay(userId: string, day: Date, excludeId: string): Promise<number | null> {
  const { start, end } = localDayBounds(day);
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select('valid_minutes')
    .eq('user_id', userId)
    .eq('status', 'finished')
    .neq('id', excludeId)
    .gte('started_at', start.toISOString())
    .lt('started_at', end.toISOString());

  if (error) {
    logger.error('Error summing focus minutes', { detail: error.message });
    return null;
  }
  return (data ?? []).reduce((sum: number, r: { valid_minutes: number }) => sum + r.valid_minutes, 0);
}

interface TransitionInput {
  readonly row: FocusSessionRow;
  readonly patch: Record<string, unknown>;
}

async function transition({ row, patch }: TransitionInput): Promise<FocusResult<FocusSessionView>> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('status', row.status)
    .select(SESSION_COLUMNS)
    .maybeSingle();

  if (error) {
    logger.error('Error updating focus session', { detail: error.message });
    return { ok: false, code: 'db_error' };
  }
  if (!data) return { ok: false, code: 'conflict' };
  return { ok: true, value: toFocusSessionView(data as FocusSessionRow) };
}

async function closeSession(row: FocusSessionRow, now: Date, note?: string): Promise<FocusResult<FocusSessionView>> {
  const alreadyToday = await sumFinishedMinutesForDay(row.user_id, new Date(row.started_at), row.id);
  if (alreadyToday === null) return { ok: false, code: 'db_error' };

  const validMinutes = computeValidMinutes({
    activeMs: activeElapsedMs(row, now),
    plannedMinutes: row.planned_minutes,
    alreadyTodayMinutes: alreadyToday,
  });
  const patch: Record<string, unknown> = {
    status: 'finished',
    ended_at: now.toISOString(),
    paused_ms: pausedMsAt(row, now),
    paused_at: null,
    valid_minutes: validMinutes,
  };
  if (note) patch.note = note;
  return transition({ row, patch });
}

function pausedMsAt(row: FocusSessionRow, now: Date): number {
  const currentPause = row.status === 'paused' && row.paused_at
    ? Math.max(0, now.getTime() - new Date(row.paused_at).getTime())
    : 0;
  return Number(row.paused_ms) + currentPause;
}

function isStale(row: FocusSessionRow, now: Date): boolean {
  return now.getTime() - new Date(row.started_at).getTime() > FOCUS_STALE_SESSION_MS;
}

/** Sesión abierta del usuario. Las olvidadas (> 12 h) se cierran con su tope y no bloquean. */
export async function getOpenSession(userId: string, now: Date): Promise<FocusResult<FocusSessionView | null>> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select(SESSION_COLUMNS)
    .eq('user_id', userId)
    .in('status', OPEN_STATUSES)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching open focus session', { detail: error.message });
    return { ok: false, code: 'db_error' };
  }
  if (!data) return { ok: true, value: null };

  const row = data as FocusSessionRow;
  if (!isStale(row, now)) return { ok: true, value: toFocusSessionView(row) };

  const closed = await closeSession(row, now);
  return closed.ok ? { ok: true, value: null } : closed;
}

async function validateTimerHabit(userId: string, habitId: string): Promise<FocusFailure | null> {
  const { data, error } = await supabaseAdmin
    .from('habits')
    .select('id, user_id, tracking_type, is_active')
    .eq('id', habitId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching habit for focus session', { detail: error.message });
    return 'db_error';
  }
  if (!data) return 'invalid_habit';
  if (data.user_id !== userId) return 'forbidden';
  if (data.tracking_type !== 'timer' || !data.is_active) return 'invalid_habit';
  return null;
}

export interface StartFocusSessionInput {
  readonly userId: string;
  readonly kind: FocusKind;
  readonly plannedMinutes: number | null;
  readonly habitId: string | null;
  readonly now: Date;
}

export async function startFocusSession(input: StartFocusSessionInput): Promise<FocusResult<FocusSessionView>> {
  const open = await getOpenSession(input.userId, input.now);
  if (!open.ok) return open;
  if (open.value) return { ok: false, code: 'conflict', open: open.value };

  if (input.habitId) {
    const habitFailure = await validateTimerHabit(input.userId, input.habitId);
    if (habitFailure) return { ok: false, code: habitFailure };
  }

  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .insert({
      user_id: input.userId,
      kind: input.kind,
      planned_minutes: input.plannedMinutes,
      habit_id: input.habitId,
      started_at: input.now.toISOString(),
      status: 'running',
    })
    .select(SESSION_COLUMNS)
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { ok: false, code: 'conflict' };
    logger.error('Error creating focus session', { detail: error.message });
    return { ok: false, code: 'db_error' };
  }
  return { ok: true, value: toFocusSessionView(data as FocusSessionRow) };
}

async function fetchOwnedSession(userId: string, sessionId: string): Promise<FocusResult<FocusSessionRow>> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select(SESSION_COLUMNS)
    .eq('id', sessionId)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching focus session', { detail: error.message });
    return { ok: false, code: 'db_error' };
  }
  if (!data) return { ok: false, code: 'not_found' };
  const row = data as FocusSessionRow;
  if (row.user_id !== userId) return { ok: false, code: 'forbidden' };
  return { ok: true, value: row };
}

function applyToRow(row: FocusSessionRow, input: UpdateFocusSessionInput, now: Date): Promise<FocusResult<FocusSessionView>> | FocusResult<FocusSessionView> {
  const isOpen = OPEN_STATUSES.includes(row.status);
  switch (input.action) {
    case 'pause':
      if (row.status !== 'running') return { ok: false, code: 'conflict' };
      return transition({ row, patch: { status: 'paused', paused_at: now.toISOString() } });
    case 'resume':
      if (row.status !== 'paused') return { ok: false, code: 'conflict' };
      return transition({ row, patch: { status: 'running', paused_ms: pausedMsAt(row, now), paused_at: null } });
    case 'finish':
      if (!isOpen) return { ok: false, code: 'conflict' };
      return closeSession(row, now, input.note);
    case 'abandon':
      if (!isOpen) return { ok: false, code: 'conflict' };
      return transition({
        row,
        patch: { status: 'abandoned', ended_at: now.toISOString(), paused_ms: pausedMsAt(row, now), paused_at: null, valid_minutes: 0 },
      });
    case 'note':
      if (row.status !== 'finished') return { ok: false, code: 'conflict' };
      return transition({ row, patch: { note: input.note || null } });
  }
}

export interface UpdateFocusSessionParams {
  readonly userId: string;
  readonly sessionId: string;
  readonly input: UpdateFocusSessionInput;
  readonly now: Date;
}

export async function updateFocusSession(params: UpdateFocusSessionParams): Promise<FocusResult<FocusSessionView>> {
  const owned = await fetchOwnedSession(params.userId, params.sessionId);
  if (!owned.ok) return owned;
  return applyToRow(owned.value, params.input, params.now);
}

export async function getFocusHistory(userId: string, now: Date): Promise<FocusResult<FocusHistory>> {
  const open = await getOpenSession(userId, now);
  if (!open.ok) return open;

  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (FOCUS_HISTORY_DAYS - 1));
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select(SESSION_COLUMNS)
    .eq('user_id', userId)
    .in('status', ['finished', 'abandoned'])
    .gte('started_at', since.toISOString())
    .order('started_at', { ascending: false })
    .limit(FOCUS_HISTORY_SESSIONS_LIMIT);

  if (error) {
    logger.error('Error fetching focus history', { detail: error.message });
    return { ok: false, code: 'db_error' };
  }

  const rows = (data ?? []) as FocusSessionRow[];
  const days = buildDailyTotals(rows, now, FOCUS_HISTORY_DAYS);
  return {
    ok: true,
    value: {
      open: open.value,
      todayMinutes: days[0].minutes,
      dailyCapMinutes: FOCUS_DAILY_CAP_MINUTES,
      days,
      sessions: rows.map(toFocusSessionView),
      serverNow: now.toISOString(),
    },
  };
}
