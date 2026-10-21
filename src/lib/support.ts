import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { verifyRecaptcha } from '@/lib/recaptcha';
import { SUPPORT_RECAPTCHA_ACTION } from '@/lib/support-contact';
import type { SupportCategory, SupportStatus } from '@/lib/schemas/support';

export const SUPPORT_RATE_LIMIT_MAX = 5;
export const SUPPORT_RATE_WINDOW_MS = 60 * 60 * 1000;
export const SUPPORT_MAX_TRACKED_IPS = 10_000;
export const ADMIN_SUPPORT_LIMIT = 100;

const TABLE = 'support_messages';
const MESSAGE_COLUMNS = 'id, user_id, email, category, message, status, created_at, answered_at';

export type SupportErrorCode = 'email_required' | 'recaptcha_failed' | 'rate_limited' | 'not_found' | 'db_error';

export type SupportResult<T = undefined> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: SupportErrorCode };

export const SUPPORT_ERRORS: Readonly<Record<SupportErrorCode, { readonly status: number; readonly message: string }>> = {
  email_required: { status: 400, message: 'Escribe un email para poder responderte' },
  recaptcha_failed: { status: 400, message: 'No hemos podido verificar el envío. Recarga la página e inténtalo de nuevo.' },
  rate_limited: { status: 429, message: 'Has enviado varios mensajes seguidos. Inténtalo dentro de una hora.' },
  not_found: { status: 404, message: 'No encontrado' },
  db_error: { status: 500, message: 'No se pudo enviar el mensaje. Inténtalo de nuevo.' },
};

export interface SubmitSupportInput {
  readonly userId: string | null;
  readonly email?: string;
  readonly category: SupportCategory;
  readonly message: string;
  readonly token: string;
  readonly ip: string;
}

export interface AdminSupportMessage {
  readonly id: string;
  readonly category: SupportCategory;
  readonly message: string;
  readonly status: SupportStatus;
  readonly email: string | null;
  readonly createdAt: string;
  readonly answeredAt: string | null;
  readonly user: { readonly id: string; readonly alias: string | null } | null;
}

export interface UpdateSupportInput {
  readonly id: string;
  readonly status: Exclude<SupportStatus, 'open'>;
}

interface SupportRow {
  readonly id: string;
  readonly user_id: string | null;
  readonly email: string | null;
  readonly category: SupportCategory;
  readonly message: string;
  readonly status: SupportStatus;
  readonly created_at: string;
  readonly answered_at: string | null;
}

interface SlidingWindowOptions {
  readonly max: number;
  readonly windowMs: number;
  readonly maxKeys: number;
}

export interface SlidingWindowLimiter {
  /** Registra un intento y devuelve `false` si `key` ya agotó su cupo en la ventana. */
  readonly consume: (key: string, now: number) => boolean;
}

const fail = (code: SupportErrorCode): { readonly ok: false; readonly code: SupportErrorCode } => ({ ok: false, code });

/**
 * Límite en memoria (por proceso, como el middleware): el cupo por IP no se
 * guarda en base de datos para no almacenar IPs junto a los mensajes.
 */
export function createSlidingWindowLimiter({ max, windowMs, maxKeys }: SlidingWindowOptions): SlidingWindowLimiter {
  const hits = new Map<string, number[]>();

  const prune = (now: number): void => {
    for (const [key, stamps] of hits) {
      if (stamps.every((stamp) => now - stamp >= windowMs)) hits.delete(key);
    }
  };

  return {
    consume: (key: string, now: number): boolean => {
      if (hits.size >= maxKeys) prune(now);
      const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      hits.set(key, [...recent, now]);
      return true;
    },
  };
}

const ipLimiter = createSlidingWindowLimiter({
  max: SUPPORT_RATE_LIMIT_MAX,
  windowMs: SUPPORT_RATE_WINDOW_MS,
  maxKeys: SUPPORT_MAX_TRACKED_IPS,
});

async function countRecentMessages(column: 'user_id' | 'email', value: string): Promise<number | null> {
  const since = new Date(Date.now() - SUPPORT_RATE_WINDOW_MS).toISOString();
  const { count, error } = await supabaseAdmin
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq(column, value)
    .gte('created_at', since);
  if (error) {
    logger.error('Error counting support messages', { detail: error.message });
    return null;
  }
  return count ?? 0;
}

async function accountEmail(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from('users').select('email').eq('id', userId).maybeSingle();
  const email: unknown = data?.email;
  return typeof email === 'string' && email.length > 0 ? email : null;
}

interface LimitKey {
  readonly column: 'user_id' | 'email';
  readonly value: string;
}

/** Con sesión, el cupo es por cuenta; sin sesión, por el email de respuesta (obligatorio). */
function limitKeyFor(input: SubmitSupportInput): LimitKey | null {
  if (input.userId) return { column: 'user_id', value: input.userId };
  if (input.email) return { column: 'email', value: input.email };
  return null;
}

async function checkSubmission(input: SubmitSupportInput, key: LimitKey): Promise<SupportErrorCode | null> {
  if (!ipLimiter.consume(input.ip, Date.now())) return 'rate_limited';
  if (!(await verifyRecaptcha(input.token, SUPPORT_RECAPTCHA_ACTION))) return 'recaptcha_failed';

  const recent = await countRecentMessages(key.column, key.value);
  if (recent === null) return 'db_error';
  return recent >= SUPPORT_RATE_LIMIT_MAX ? 'rate_limited' : null;
}

export async function submitSupportMessage(input: SubmitSupportInput): Promise<SupportResult<{ readonly id: string }>> {
  const key = limitKeyFor(input);
  if (!key) return fail('email_required');
  const invalid = await checkSubmission(input, key);
  if (invalid) return fail(invalid);

  // Sin email explícito, la clave es la cuenta: se responde a su email.
  const email = input.email ?? (await accountEmail(key.value));
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .insert({ user_id: input.userId, email, category: input.category, message: input.message })
    .select('id')
    .single();
  if (error || !data) {
    logger.error('Error creating support message', { detail: error?.message ?? 'no row returned' });
    return fail('db_error');
  }
  return { ok: true, data: { id: data.id } };
}

async function aliasesFor(userIds: readonly string[]): Promise<ReadonlyMap<string, string | null>> {
  if (userIds.length === 0) return new Map();
  const { data } = await supabaseAdmin.from('users').select('id, alias').in('id', [...userIds]);
  const rows = (data ?? []) as readonly { readonly id: string; readonly alias: string | null }[];
  return new Map(rows.map((row) => [row.id, row.alias]));
}

function toAdminMessage(row: SupportRow, aliases: ReadonlyMap<string, string | null>): AdminSupportMessage {
  return {
    id: row.id,
    category: row.category,
    message: row.message,
    status: row.status,
    email: row.email,
    createdAt: row.created_at,
    answeredAt: row.answered_at,
    user: row.user_id ? { id: row.user_id, alias: aliases.get(row.user_id) ?? null } : null,
  };
}

export async function listSupportMessages(status: SupportStatus): Promise<SupportResult<readonly AdminSupportMessage[]>> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select(MESSAGE_COLUMNS)
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(ADMIN_SUPPORT_LIMIT);
  if (error) {
    logger.error('Error listing support messages', { detail: error.message });
    return fail('db_error');
  }

  const rows = (data ?? []) as readonly SupportRow[];
  const userIds = [...new Set(rows.flatMap((row) => (row.user_id ? [row.user_id] : [])))];
  const aliases = await aliasesFor(userIds);
  return { ok: true, data: rows.map((row) => toAdminMessage(row, aliases)) };
}

export async function updateSupportMessage({ id, status }: UpdateSupportInput): Promise<SupportResult> {
  const changes = status === 'answered' ? { status, answered_at: new Date().toISOString() } : { status };
  const { data, error } = await supabaseAdmin.from(TABLE).update(changes).eq('id', id).select('id').maybeSingle();
  if (error) {
    logger.error('Error updating support message', { detail: error.message });
    return fail('db_error');
  }
  if (!data) return fail('not_found');
  return { ok: true, data: undefined };
}
