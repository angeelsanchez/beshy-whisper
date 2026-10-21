import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';

export type ExportRow = Record<string, unknown>;

type SectionFilter =
  | { readonly kind: 'eq'; readonly column: string }
  | { readonly kind: 'either'; readonly columns: readonly [string, string] };

interface ExportSection {
  readonly key: string;
  readonly table: string;
  readonly filter: SectionFilter;
  /** Columnas de orden estable para paginar (deben existir en la tabla). */
  readonly orderBy: readonly string[];
  /**
   * Tablas de migraciones recientes que quizá aún no estén aplicadas en todos
   * los entornos: si la lectura falla, la sección se marca como no disponible
   * en vez de tumbar todo el export.
   */
  readonly optional?: boolean;
}

const byUser = (column = 'user_id'): SectionFilter => ({ kind: 'eq', column });
const BY_ID = ['id'] as const;

export const EXPORT_SECTIONS: readonly ExportSection[] = [
  { key: 'whispers', table: 'entries', filter: byUser(), orderBy: BY_ID },
  { key: 'objectives', table: 'objectives', filter: byUser(), orderBy: BY_ID },
  { key: 'habits', table: 'habits', filter: byUser(), orderBy: BY_ID },
  { key: 'habitLogs', table: 'habit_logs', filter: byUser(), orderBy: BY_ID },
  { key: 'habitBadges', table: 'habit_badges', filter: byUser(), orderBy: BY_ID },
  {
    key: 'habitPartners',
    table: 'habit_links',
    filter: { kind: 'either', columns: ['requester_id', 'responder_id'] },
    orderBy: BY_ID,
  },
  { key: 'manifestations', table: 'manifestations', filter: byUser(), orderBy: BY_ID },
  { key: 'manifestationLogs', table: 'manifestation_logs', filter: byUser(), orderBy: BY_ID },
  { key: 'likes', table: 'likes', filter: byUser(), orderBy: BY_ID },
  { key: 'reposts', table: 'reposts', filter: byUser(), orderBy: BY_ID },
  { key: 'following', table: 'follows', filter: byUser('follower_id'), orderBy: ['following_id'] },
  { key: 'followers', table: 'follows', filter: byUser('following_id'), orderBy: ['follower_id'] },
  { key: 'initiatives', table: 'initiative_participants', filter: byUser(), orderBy: BY_ID },
  { key: 'initiativeCheckIns', table: 'initiative_logs', filter: byUser(), orderBy: BY_ID },
  { key: 'challengeEntries', table: 'challenge_entries', filter: byUser(), orderBy: ['challenge_id', 'entry_id'] },
  { key: 'directMessagesSent', table: 'direct_messages', filter: byUser('sender_id'), orderBy: BY_ID },
  { key: 'focusSessions', table: 'focus_sessions', filter: byUser(), orderBy: BY_ID, optional: true },
  { key: 'frogs', table: 'frogs', filter: byUser(), orderBy: BY_ID, optional: true },
  { key: 'frogSteps', table: 'frog_steps', filter: byUser(), orderBy: BY_ID, optional: true },
  { key: 'guidedQuestions', table: 'user_guided_questions', filter: byUser(), orderBy: BY_ID, optional: true },
  { key: 'blockedUsers', table: 'user_blocks', filter: byUser('blocker_id'), orderBy: ['blocked_id'], optional: true },
  { key: 'townSettings', table: 'town_settings', filter: byUser(), orderBy: ['user_id'], optional: true },
  { key: 'townNotesWritten', table: 'town_visit_notes', filter: byUser('author_id'), orderBy: BY_ID, optional: true },
  { key: 'townNotesReceived', table: 'town_visit_notes', filter: byUser('owner_id'), orderBy: BY_ID, optional: true },
  { key: 'supportMessages', table: 'support_messages', filter: byUser(), orderBy: BY_ID, optional: true },
];

/**
 * Claves que nunca salen en un export aunque estén en la fila: secretos de
 * auth, identificadores de proveedores externos y la IP de publicación (dato
 * de seguridad interno, no contenido del usuario).
 */
export const EXPORT_REDACTED_KEYS: ReadonlySet<string> = new Set([
  'password_hash',
  'reset_token',
  'reset_token_expires',
  'google_id',
  'provider_id',
  'ip',
  'stripe_customer_id',
  'stripe_subscription_id',
]);

const SUBSCRIPTION_EXPORT_COLUMNS =
  'plan_code, status, trial_end, current_period_end, cancel_at_period_end, created_at';

export const EXPORT_PAGE_SIZE = 1000;
export const EXPORT_MAX_ROWS_PER_SECTION = 20_000;
export const EXPORT_FORMAT_VERSION = 1;

export function redactRow(row: ExportRow): ExportRow {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !EXPORT_REDACTED_KEYS.has(key)));
}

export class DataExportError extends Error {
  constructor(readonly section: string, detail: string) {
    super(`Export section ${section} failed: ${detail}`);
    this.name = 'DataExportError';
  }
}

interface PageRequest {
  readonly section: ExportSection;
  readonly userId: string;
  readonly offset: number;
}

async function fetchPage({ section, userId, offset }: PageRequest): Promise<ExportRow[]> {
  const base = supabaseAdmin.from(section.table).select('*');
  let query =
    section.filter.kind === 'eq'
      ? base.eq(section.filter.column, userId)
      : base.or(section.filter.columns.map(column => `${column}.eq.${userId}`).join(','));
  for (const column of section.orderBy) {
    query = query.order(column, { ascending: true });
  }

  const { data, error } = await query.range(offset, offset + EXPORT_PAGE_SIZE - 1);
  if (error) throw new DataExportError(section.key, error.message);
  return (data ?? []) as ExportRow[];
}

interface SectionResult {
  readonly rows: ExportRow[];
  readonly truncated: boolean;
}

async function fetchSection(section: ExportSection, userId: string): Promise<SectionResult> {
  const rows: ExportRow[] = [];
  for (let offset = 0; offset < EXPORT_MAX_ROWS_PER_SECTION; offset += EXPORT_PAGE_SIZE) {
    const page = await fetchPage({ section, userId, offset });
    rows.push(...page.map(redactRow));
    if (page.length < EXPORT_PAGE_SIZE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

async function fetchSingle(table: string, columns: string, userId: string, idColumn: string): Promise<ExportRow | null> {
  const { data, error } = await supabaseAdmin.from(table).select(columns).eq(idColumn, userId).maybeSingle();
  if (error) throw new DataExportError(table, error.message);
  return data ? redactRow(data as unknown as ExportRow) : null;
}

export interface UserDataExport {
  readonly format: 'beshy-whisper-export';
  readonly version: number;
  readonly exportedAt: string;
  readonly profile: ExportRow | null;
  readonly subscription: ExportRow | null;
  readonly data: Readonly<Record<string, ExportRow[]>>;
  /** Secciones opcionales que no se pudieron leer en este entorno. */
  readonly unavailableSections: readonly string[];
  /** Secciones que superan `EXPORT_MAX_ROWS_PER_SECTION` y salen recortadas. */
  readonly truncatedSections: readonly string[];
}

/**
 * Todos los datos propios del usuario en un único objeto JSON. Solo filas
 * filtradas por su id (nunca contenido ajeno salvo ids de con quién se
 * relaciona) y sin secretos (`EXPORT_REDACTED_KEYS`). Lanza
 * `DataExportError` si falla una sección obligatoria: un export incompleto
 * en silencio sería peor que un error.
 */
export async function buildUserDataExport(userId: string, now: Date = new Date()): Promise<UserDataExport> {
  const [profile, subscription] = await Promise.all([
    fetchSingle('users', '*', userId, 'id'),
    fetchSingle('subscriptions', SUBSCRIPTION_EXPORT_COLUMNS, userId, 'user_id'),
  ]);

  const data: Record<string, ExportRow[]> = {};
  const unavailableSections: string[] = [];
  const truncatedSections: string[] = [];

  for (const section of EXPORT_SECTIONS) {
    try {
      const { rows, truncated } = await fetchSection(section, userId);
      data[section.key] = rows;
      if (truncated) truncatedSections.push(section.key);
    } catch (err) {
      if (!section.optional) throw err;
      logger.warn('Optional export section unavailable', { section: section.key });
      unavailableSections.push(section.key);
    }
  }

  return {
    format: 'beshy-whisper-export',
    version: EXPORT_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    profile,
    subscription,
    data,
    unavailableSections,
    truncatedSections,
  };
}

export function exportFileName(now: Date = new Date()): string {
  return `beshy-whisper-datos-${now.toISOString().slice(0, 10)}.json`;
}

export const EXPORT_RATE_LIMIT_MS = 60_000;
const RATE_LIMIT_PRUNE_THRESHOLD = 1000;
const lastExportAt = new Map<string, number>();

export interface ExportSlot {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

function pruneExpired(now: number): void {
  if (lastExportAt.size < RATE_LIMIT_PRUNE_THRESHOLD) return;
  for (const [userId, at] of lastExportAt) {
    if (now - at >= EXPORT_RATE_LIMIT_MS) lastExportAt.delete(userId);
  }
}

/**
 * Un export por usuario y minuto (en memoria del proceso: STG y PROD corren
 * en un único proceso PM2). Reserva el hueco al permitirlo; si el export
 * falla, `releaseExportSlot` lo devuelve para poder reintentar.
 */
export function claimExportSlot(userId: string, now: number = Date.now()): ExportSlot {
  pruneExpired(now);
  const last = lastExportAt.get(userId);
  if (last !== undefined && now - last < EXPORT_RATE_LIMIT_MS) {
    return { allowed: false, retryAfterSeconds: Math.ceil((EXPORT_RATE_LIMIT_MS - (now - last)) / 1000) };
  }
  lastExportAt.set(userId, now);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function releaseExportSlot(userId: string): void {
  lastExportAt.delete(userId);
}
