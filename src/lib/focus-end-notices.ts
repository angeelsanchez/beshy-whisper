import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { sendPushToUserIfEnabled } from '@/lib/push-notify';
import { getBatchUserPreferences, isNotificationEnabled } from '@/lib/notification-preferences';
import { FOCUS_STALE_SESSION_MS, type FocusKind, type FocusStatus } from '@/lib/focus-sessions';
import { FOCUS_END_PATH, buildFocusEndCopy, isFocusEndNoticeDue } from '@/lib/focus-end';

/** Tope de sesiones por ejecución para que un cron atrasado no se dispare. */
export const FOCUS_END_BATCH_LIMIT = 500;

const CANDIDATE_COLUMNS = 'id, user_id, kind, planned_minutes, started_at, paused_ms, status';
const NOTICE_COLUMN = 'end_notified_at';
const POSTGRES_UNDEFINED_COLUMN = '42703';
const POSTGREST_UNKNOWN_COLUMN = 'PGRST204';
const FOCUS_END_TAG_PREFIX = 'focus-end-';

interface CandidateRow {
  readonly id: string;
  readonly user_id: string;
  readonly kind: FocusKind;
  readonly planned_minutes: number;
  readonly started_at: string;
  readonly paused_ms: number;
  readonly status: FocusStatus;
}

interface DbError {
  readonly code?: string;
  readonly message?: string;
}

export interface FocusEndNoticeResult {
  readonly candidates: number;
  readonly sent: number;
  /** La migración 20261021000005_focus_end_notice.sql aún no está aplicada. */
  readonly skipped?: 'column_missing';
}

const COLUMN_MISSING = 'column_missing';
type ColumnMissing = typeof COLUMN_MISSING;

let missingColumnReported = false;

function isMissingNoticeColumn(error: DbError): boolean {
  if (error.code === POSTGRES_UNDEFINED_COLUMN || error.code === POSTGREST_UNKNOWN_COLUMN) return true;
  return (error.message ?? '').includes(NOTICE_COLUMN);
}

function reportMissingColumn(): void {
  if (missingColumnReported) return;
  missingColumnReported = true;
  logger.warn('focus_sessions.end_notified_at missing: apply 20261021000005_focus_end_notice.sql. Skipping focus end notices.');
}

async function listCandidates(now: Date): Promise<CandidateRow[] | ColumnMissing> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .select(CANDIDATE_COLUMNS)
    .eq('status', 'running')
    .not('planned_minutes', 'is', null)
    .is(NOTICE_COLUMN, null)
    .gte('started_at', new Date(now.getTime() - FOCUS_STALE_SESSION_MS).toISOString())
    .order('started_at', { ascending: true })
    .limit(FOCUS_END_BATCH_LIMIT);

  if (error) {
    if (isMissingNoticeColumn(error)) return COLUMN_MISSING;
    throw new Error(`list focus end candidates: ${error.message}`);
  }
  return (data ?? []) as CandidateRow[];
}

/** UPDATE condicional: solo una ejecución (o una réplica) gana el aviso de cada sesión. */
async function claimEndNotice(sessionId: string, now: Date): Promise<boolean | ColumnMissing> {
  const { data, error } = await supabaseAdmin
    .from('focus_sessions')
    .update({ [NOTICE_COLUMN]: now.toISOString() })
    .eq('id', sessionId)
    .eq('status', 'running')
    .is(NOTICE_COLUMN, null)
    .select('id');

  if (error) {
    if (isMissingNoticeColumn(error)) return COLUMN_MISSING;
    throw new Error(`claim focus end notice: ${error.message}`);
  }
  return Array.isArray(data) && data.length > 0;
}

function isDue(row: CandidateRow, now: Date): boolean {
  return isFocusEndNoticeDue({
    startedAt: row.started_at,
    pausedMs: Number(row.paused_ms),
    plannedMinutes: row.planned_minutes,
    status: row.status,
    nowMs: now.getTime(),
  });
}

/**
 * Un intento por sesión: si el push no sale (sin token, PUSH_ENABLED=false) no se
 * reintenta cada minuto; el aviso es una ayuda, no algo que se pierda.
 */
async function notifyOne(row: CandidateRow, now: Date): Promise<boolean | ColumnMissing> {
  const claimed = await claimEndNotice(row.id, now);
  if (claimed !== true) return claimed;

  const copy = buildFocusEndCopy(row.kind, row.planned_minutes);
  return sendPushToUserIfEnabled(
    row.user_id,
    { title: copy.title, body: copy.body, tag: `${FOCUS_END_TAG_PREFIX}${row.id}`, data: { url: FOCUS_END_PATH, type: 'focus_end' } },
    'focus_end'
  );
}

/**
 * Aviso de "sesión completada" para quien tiene la app en segundo plano. No cierra
 * la sesión: solo avisa una vez, poco después del final previsto.
 */
export async function sendFocusEndNotices(now: Date = new Date()): Promise<FocusEndNoticeResult> {
  const rows = await listCandidates(now);
  if (rows === COLUMN_MISSING) {
    reportMissingColumn();
    return { candidates: 0, sent: 0, skipped: COLUMN_MISSING };
  }

  const due = rows.filter((row) => isDue(row, now));
  if (due.length === 0) return { candidates: 0, sent: 0 };

  const prefs = await getBatchUserPreferences([...new Set(due.map((row) => row.user_id))]);
  let sent = 0;
  for (const row of due) {
    if (!isNotificationEnabled(prefs.get(row.user_id) ?? null, 'focus_end')) continue;
    try {
      const outcome = await notifyOne(row, now);
      if (outcome === COLUMN_MISSING) {
        reportMissingColumn();
        return { candidates: due.length, sent, skipped: COLUMN_MISSING };
      }
      if (outcome) sent++;
    } catch (error) {
      logger.error('Error sending focus end notice', {
        sessionId: row.id,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  logger.info('Focus end notices processed', { candidates: due.length, sent });
  return { candidates: due.length, sent };
}
