import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import type { ReportReason, ReportStatus } from '@/lib/schemas/user-safety';

export const MAX_REPORTS_PER_DAY = 20;
export const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const ADMIN_REPORTS_LIMIT = 100;

export type SafetyErrorCode = 'self' | 'not_found' | 'entry_mismatch' | 'rate_limited' | 'db_error';

export type SafetyResult<T = undefined> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: SafetyErrorCode };

export interface BlockRelations {
  readonly blocked: readonly string[];
  readonly blockedBy: readonly string[];
}

export interface CreateReportInput {
  readonly reporterId: string;
  readonly targetUserId: string;
  readonly entryId?: string;
  readonly reason: ReportReason;
  readonly details?: string;
}

export interface UpdateReportInput {
  readonly reportId: string;
  readonly adminId: string;
  readonly status: Exclude<ReportStatus, 'open'>;
  readonly hideEntry: boolean;
}

export interface AdminReport {
  readonly id: string;
  readonly reason: ReportReason;
  readonly details: string | null;
  readonly status: ReportStatus;
  readonly createdAt: string;
  readonly reporter: { readonly id: string; readonly alias: string | null };
  readonly target: { readonly id: string; readonly alias: string | null; readonly name: string | null };
  readonly entry: { readonly id: string; readonly mensaje: string; readonly hiddenAt: string | null } | null;
}

interface ReportRow {
  readonly id: string;
  readonly reporter_id: string;
  readonly target_user_id: string;
  readonly entry_id: string | null;
  readonly reason: ReportReason;
  readonly details: string | null;
  readonly status: ReportStatus;
  readonly created_at: string;
}

interface UserRow {
  readonly id: string;
  readonly alias: string | null;
  readonly name: string | null;
}

interface EntryRow {
  readonly id: string;
  readonly mensaje: string;
  readonly hidden_at: string | null;
}

export const SAFETY_ERRORS: Readonly<Record<SafetyErrorCode, { readonly status: number; readonly message: string }>> = {
  self: { status: 400, message: 'No puedes hacer esto contigo mismo' },
  not_found: { status: 404, message: 'No encontrado' },
  entry_mismatch: { status: 400, message: 'El whisper no corresponde a este usuario' },
  rate_limited: { status: 429, message: 'Has enviado demasiadas denuncias hoy. Inténtalo mañana.' },
  db_error: { status: 500, message: 'Error interno' },
};

const fail = (code: SafetyErrorCode): { readonly ok: false; readonly code: SafetyErrorCode } => ({ ok: false, code });

export async function getBlockRelations(userId: string): Promise<BlockRelations> {
  const { data, error } = await supabaseAdmin
    .from('user_blocks')
    .select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);

  if (error) {
    logger.error('Error fetching block relations', { detail: error.message });
    return { blocked: [], blockedBy: [] };
  }

  const rows = data ?? [];
  return {
    blocked: rows.filter((r) => r.blocker_id === userId).map((r) => r.blocked_id),
    blockedBy: rows.filter((r) => r.blocked_id === userId).map((r) => r.blocker_id),
  };
}

/** Usuarios que el viewer no debe ver ni con los que puede interactuar (en ambos sentidos). */
export async function getHiddenUserIds(userId: string): Promise<ReadonlySet<string>> {
  const { blocked, blockedBy } = await getBlockRelations(userId);
  return new Set([...blocked, ...blockedBy]);
}

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('user_blocks')
    .select('blocker_id')
    .or(`and(blocker_id.eq.${userA},blocked_id.eq.${userB}),and(blocker_id.eq.${userB},blocked_id.eq.${userA})`)
    .limit(1);

  if (error) {
    // Fail closed: ante la duda, tratar como bloqueado.
    logger.error('Error checking block between users', { detail: error.message });
    return true;
  }
  return (data ?? []).length > 0;
}

async function userExists(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from('users').select('id').eq('id', userId).maybeSingle();
  return Boolean(data);
}

export async function blockUser(blockerId: string, blockedId: string): Promise<SafetyResult> {
  if (blockerId === blockedId) return fail('self');
  if (!(await userExists(blockedId))) return fail('not_found');

  const { error } = await supabaseAdmin
    .from('user_blocks')
    .upsert({ blocker_id: blockerId, blocked_id: blockedId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true });

  if (error) {
    logger.error('Error blocking user', { detail: error.message });
    return fail('db_error');
  }

  // Bloquear corta el follow en ambos sentidos (y con él el DM, que exige follow mutuo).
  const { error: followError } = await supabaseAdmin
    .from('follows')
    .delete()
    .or(`and(follower_id.eq.${blockerId},following_id.eq.${blockedId}),and(follower_id.eq.${blockedId},following_id.eq.${blockerId})`);

  if (followError) {
    logger.warn('Error removing follows after block', { detail: followError.message });
  }

  return { ok: true, data: undefined };
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<SafetyResult> {
  if (blockerId === blockedId) return fail('self');

  const { error } = await supabaseAdmin
    .from('user_blocks')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);

  if (error) {
    logger.error('Error unblocking user', { detail: error.message });
    return fail('db_error');
  }
  return { ok: true, data: undefined };
}

async function countRecentReports(reporterId: string): Promise<number | null> {
  const since = new Date(Date.now() - REPORT_WINDOW_MS).toISOString();
  const { count, error } = await supabaseAdmin
    .from('user_reports')
    .select('id', { count: 'exact', head: true })
    .eq('reporter_id', reporterId)
    .gte('created_at', since);

  if (error) {
    logger.error('Error counting reports', { detail: error.message });
    return null;
  }
  return count ?? 0;
}

async function entryBelongsTo(entryId: string, userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from('entries').select('user_id').eq('id', entryId).maybeSingle();
  return Boolean(data) && data?.user_id === userId;
}

async function validateReport(input: CreateReportInput): Promise<SafetyErrorCode | null> {
  if (input.reporterId === input.targetUserId) return 'self';
  if (!(await userExists(input.targetUserId))) return 'not_found';
  if (input.entryId && !(await entryBelongsTo(input.entryId, input.targetUserId))) return 'entry_mismatch';

  const recent = await countRecentReports(input.reporterId);
  if (recent === null) return 'db_error';
  if (recent >= MAX_REPORTS_PER_DAY) return 'rate_limited';
  return null;
}

export async function createReport(input: CreateReportInput): Promise<SafetyResult<{ readonly id: string }>> {
  const invalid = await validateReport(input);
  if (invalid) return fail(invalid);

  const { data, error } = await supabaseAdmin
    .from('user_reports')
    .insert({
      reporter_id: input.reporterId,
      target_user_id: input.targetUserId,
      entry_id: input.entryId ?? null,
      reason: input.reason,
      details: input.details ? input.details : null,
    })
    .select('id')
    .single();

  if (error || !data) {
    logger.error('Error creating report', { detail: error?.message });
    return fail('db_error');
  }
  return { ok: true, data: { id: data.id } };
}

function toAdminReport(row: ReportRow, users: ReadonlyMap<string, UserRow>, entries: ReadonlyMap<string, EntryRow>): AdminReport {
  const reporter = users.get(row.reporter_id);
  const target = users.get(row.target_user_id);
  const entry = row.entry_id ? entries.get(row.entry_id) : undefined;
  return {
    id: row.id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: row.created_at,
    reporter: { id: row.reporter_id, alias: reporter?.alias ?? null },
    target: { id: row.target_user_id, alias: target?.alias ?? null, name: target?.name ?? null },
    entry: entry ? { id: entry.id, mensaje: entry.mensaje, hiddenAt: entry.hidden_at } : null,
  };
}

async function fetchReportRelations(rows: readonly ReportRow[]): Promise<{
  users: ReadonlyMap<string, UserRow>;
  entries: ReadonlyMap<string, EntryRow>;
}> {
  const userIds = [...new Set(rows.flatMap((r) => [r.reporter_id, r.target_user_id]))];
  const entryIds = [...new Set(rows.map((r) => r.entry_id).filter((id): id is string => Boolean(id)))];

  const [{ data: users }, { data: entries }] = await Promise.all([
    supabaseAdmin.from('users').select('id, alias, name').in('id', userIds),
    entryIds.length > 0
      ? supabaseAdmin.from('entries').select('id, mensaje, hidden_at').in('id', entryIds)
      : Promise.resolve({ data: [] as EntryRow[] }),
  ]);

  return {
    users: new Map(((users ?? []) as UserRow[]).map((u) => [u.id, u])),
    entries: new Map(((entries ?? []) as EntryRow[]).map((e) => [e.id, e])),
  };
}

export async function listReports(status: ReportStatus): Promise<SafetyResult<readonly AdminReport[]>> {
  const { data, error } = await supabaseAdmin
    .from('user_reports')
    .select('id, reporter_id, target_user_id, entry_id, reason, details, status, created_at')
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(ADMIN_REPORTS_LIMIT);

  if (error) {
    logger.error('Error listing reports', { detail: error.message });
    return fail('db_error');
  }

  const rows = (data ?? []) as ReportRow[];
  if (rows.length === 0) return { ok: true, data: [] };

  const { users, entries } = await fetchReportRelations(rows);
  return { ok: true, data: rows.map((row) => toAdminReport(row, users, entries)) };
}

async function hideEntry(entryId: string): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from('entries')
    .update({ hidden_at: new Date().toISOString() })
    .eq('id', entryId)
    .is('hidden_at', null);

  if (error) {
    logger.error('Error hiding entry', { detail: error.message });
    return false;
  }
  return true;
}

export async function updateReport(input: UpdateReportInput): Promise<SafetyResult> {
  const { data: report } = await supabaseAdmin
    .from('user_reports')
    .select('id, entry_id')
    .eq('id', input.reportId)
    .maybeSingle();

  if (!report) return fail('not_found');
  if (input.hideEntry && !report.entry_id) return fail('entry_mismatch');
  if (input.hideEntry && report.entry_id && !(await hideEntry(report.entry_id))) return fail('db_error');

  const { error } = await supabaseAdmin
    .from('user_reports')
    .update({ status: input.hideEntry ? 'actioned' : input.status, reviewed_at: new Date().toISOString(), reviewed_by: input.adminId })
    .eq('id', input.reportId);

  if (error) {
    logger.error('Error updating report', { detail: error.message });
    return fail('db_error');
  }
  return { ok: true, data: undefined };
}
