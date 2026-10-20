import type { PlanCode } from '@/lib/pricing';
import { FROG_TEMPLATES, type FrogBarrier } from '@/data/frog-templates';
import { MAX_WHISPER_LENGTH } from '@/lib/constants';

/**
 * Lógica pura de los sapos (sin acceso a BD, importable desde cliente).
 * Mecánica: docs/PLAN_PRODUCTO_V2.md §8. El acceso a datos está en
 * src/lib/frogs-store.ts.
 */

export const FROG_TITLE_MAX = 120;
export const FROG_STEP_MAX = 140;
export const FROG_FEELING_MAX = 200;
export const MAX_FROG_STEP_DEPTH = 3;
export const MAX_FROG_STEPS = 30;
export const MAX_STEPS_PER_REQUEST = 8;
export const FROG_HISTORY_PAGE_SIZE = 20;
export const NUDGE_WINDOW_MINUTES = 30;
export const NUDGE_EARLIEST_MINUTES = 5 * 60;
export const NUDGE_LATEST_MINUTES = 12 * 60 + 59;
export const DEFAULT_NUDGE_TIME = '08:00';
export const FIRST_STEP_MINUTES = 2;

const MINUTES_PER_HOUR = 60;
const DAYS_PER_WEEK = 7;
const SUNDAY = 0;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const FROG_STATUSES = ['pending', 'first_step', 'done'] as const;
export type FrogStatus = (typeof FROG_STATUSES)[number];

export const FROG_ACTIONS = ['first_step_done', 'undo_first_step', 'done', 'reopen'] as const;
export type FrogAction = (typeof FROG_ACTIONS)[number];

export const FROG_STATUS_LABELS: Readonly<Record<FrogStatus, string>> = {
  pending: 'Pendiente',
  first_step: 'Primer paso hecho',
  done: 'Hecho',
};

export interface FrogRow {
  readonly id: string;
  readonly user_id: string;
  readonly frog_date: string;
  readonly title: string;
  readonly first_step: string;
  readonly barrier: FrogBarrier | null;
  readonly status: FrogStatus;
  readonly first_step_done_at: string | null;
  readonly done_at: string | null;
  readonly feeling: string | null;
  readonly created_at: string;
}

export interface FrogStepRow {
  readonly id: string;
  readonly frog_id: string;
  readonly parent_id: string | null;
  readonly depth: number;
  readonly text: string;
  readonly done: boolean;
  readonly position: number;
}

export interface FrogStep {
  readonly id: string;
  readonly parentId: string | null;
  readonly depth: number;
  readonly text: string;
  readonly done: boolean;
  readonly children: ReadonlyArray<FrogStep>;
}

export interface Frog {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly firstStep: string;
  readonly barrier: FrogBarrier | null;
  readonly status: FrogStatus;
  readonly firstStepDoneAt: string | null;
  readonly doneAt: string | null;
  readonly feeling: string | null;
  readonly steps: ReadonlyArray<FrogStep>;
}

export interface FrogFeatures {
  readonly branching: boolean;
  readonly templates: boolean;
  readonly reminder: boolean;
  readonly history: boolean;
  readonly share: boolean;
  readonly review: boolean;
}

export type FrogFeature = keyof FrogFeatures;

export const FROG_FEATURE_MIN_PLAN: Readonly<Record<FrogFeature, PlanCode>> = {
  branching: 'plus',
  templates: 'plus',
  reminder: 'plus',
  history: 'plus',
  share: 'pro',
  review: 'pro',
};

const PLAN_RANK: Readonly<Record<PlanCode, number>> = { free: 0, plus: 1, pro: 2 };

export function getFrogFeatures(plan: PlanCode): FrogFeatures {
  const allowed = (feature: FrogFeature): boolean => PLAN_RANK[plan] >= PLAN_RANK[FROG_FEATURE_MIN_PLAN[feature]];
  return {
    branching: allowed('branching'),
    templates: allowed('templates'),
    reminder: allowed('reminder'),
    history: allowed('history'),
    share: allowed('share'),
    review: allowed('review'),
  };
}

export const FROG_UPGRADE_MESSAGES: Readonly<Record<FrogFeature, string>> = {
  branching: 'Trocear el sapo en pasos está en Plus.',
  templates: 'Las sugerencias por bloqueo están en Plus.',
  reminder: 'El recordatorio matinal está en Plus.',
  history: 'El historial de sapos está en Plus.',
  share: 'Compartir el sapo con un partner está en Pro.',
  review: 'La revisión semanal está en Pro.',
};

export function buildStepTree(rows: ReadonlyArray<FrogStepRow>): ReadonlyArray<FrogStep> {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const build = (parentId: string | null): ReadonlyArray<FrogStep> =>
    sorted
      .filter((row) => row.parent_id === parentId)
      .map((row) => ({
        id: row.id,
        parentId: row.parent_id,
        depth: row.depth,
        text: row.text,
        done: row.done,
        children: build(row.id),
      }));
  return build(null);
}

export function mapFrogRow(row: FrogRow, steps: ReadonlyArray<FrogStepRow> = []): Frog {
  return {
    id: row.id,
    date: row.frog_date,
    title: row.title,
    firstStep: row.first_step,
    barrier: row.barrier,
    status: row.status,
    firstStepDoneAt: row.first_step_done_at,
    doneAt: row.done_at,
    feeling: row.feeling,
    steps: buildStepTree(steps),
  };
}

export type ChildDepthResult = { readonly ok: true; readonly depth: number } | { readonly ok: false };

export function computeChildDepth(parentDepth: number | null): ChildDepthResult {
  const depth = parentDepth === null ? 1 : parentDepth + 1;
  return depth <= MAX_FROG_STEP_DEPTH ? { ok: true, depth } : { ok: false };
}

export interface FrogStatusPatch {
  readonly status: FrogStatus;
  readonly first_step_done_at: string | null;
  readonly done_at: string | null;
}

interface FrogTimestamps {
  readonly status: FrogStatus;
  readonly firstStepDoneAt: string | null;
}

/** Devuelve el cambio de estado, o null si la acción no aplica al estado actual. */
export function applyFrogAction(current: FrogTimestamps, action: FrogAction, nowIso: string): FrogStatusPatch | null {
  switch (action) {
    case 'first_step_done':
      return current.status === 'pending'
        ? { status: 'first_step', first_step_done_at: nowIso, done_at: null }
        : null;
    case 'undo_first_step':
      return current.status === 'first_step' ? { status: 'pending', first_step_done_at: null, done_at: null } : null;
    case 'done':
      return current.status === 'done'
        ? null
        : { status: 'done', first_step_done_at: current.firstStepDoneAt ?? nowIso, done_at: nowIso };
    case 'reopen':
      return current.status === 'done'
        ? { status: 'first_step', first_step_done_at: current.firstStepDoneAt ?? nowIso, done_at: null }
        : null;
  }
}

export function canWriteFeeling(status: FrogStatus): boolean {
  return status === 'done';
}

export function parseTimeToMinutes(time: string): number | null {
  const match = TIME_REGEX.exec(time);
  if (!match) return null;
  return Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
}

export function isMorningNudgeTime(time: string): boolean {
  const minutes = parseTimeToMinutes(time);
  return minutes !== null && minutes >= NUDGE_EARLIEST_MINUTES && minutes <= NUDGE_LATEST_MINUTES;
}

/** El cron corre cada pocos minutos; se envía dentro de [hora, hora + ventana). */
export function isWithinNudgeWindow(nudgeTime: string, nowMinutes: number): boolean {
  const target = parseTimeToMinutes(nudgeTime);
  if (target === null) return false;
  return nowMinutes >= target && nowMinutes < target + NUDGE_WINDOW_MINUTES;
}

export interface FrogNudgeCopy {
  readonly title: string;
  readonly body: string;
}

/** Sin culpa ni urgencia: solo recuerda el primer paso. */
export function buildFrogNudgeCopy(firstStep: string | null): FrogNudgeCopy {
  if (firstStep) {
    return { title: 'Tu sapo de hoy', body: `${firstStep} (${FIRST_STEP_MINUTES} min)` };
  }
  return {
    title: '¿Cuál es tu sapo hoy?',
    body: `Nombra la tarea que más te cuesta y empieza por ${FIRST_STEP_MINUTES} minutos.`,
  };
}

export function shouldNudgeForFrog(frog: { readonly status: FrogStatus } | null): boolean {
  return frog === null || frog.status === 'pending';
}

function parseDateUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function formatDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isValidDateString(date: string): boolean {
  return DATE_REGEX.test(date) && !Number.isNaN(parseDateUtc(date).getTime()) && formatDateUtc(parseDateUtc(date)) === date;
}

export function addDays(date: string, days: number): string {
  return formatDateUtc(new Date(parseDateUtc(date).getTime() + days * MS_PER_DAY));
}

export interface WeekRange {
  readonly start: string;
  readonly end: string;
}

/** Semana de lunes a domingo que contiene `date`. */
export function getWeekRange(date: string): WeekRange {
  const weekday = parseDateUtc(date).getUTCDay();
  const offsetToMonday = weekday === SUNDAY ? DAYS_PER_WEEK - 1 : weekday - 1;
  const start = addDays(date, -offsetToMonday);
  return { start, end: addDays(start, DAYS_PER_WEEK - 1) };
}

export function isSunday(date: string): boolean {
  return parseDateUtc(date).getUTCDay() === SUNDAY;
}

export interface WeeklyReview {
  readonly weekStart: string;
  readonly weekEnd: string;
  readonly named: number;
  readonly firstSteps: number;
  readonly eaten: number;
  readonly topBarrier: { readonly barrier: FrogBarrier; readonly label: string; readonly count: number } | null;
  readonly bestFirstStep: { readonly text: string; readonly frogTitle: string } | null;
}

type ReviewFrog = Pick<FrogRow, 'frog_date' | 'title' | 'first_step' | 'barrier' | 'status' | 'first_step_done_at' | 'done_at'>;

function findTopBarrier(frogs: ReadonlyArray<ReviewFrog>): WeeklyReview['topBarrier'] {
  const counts = new Map<FrogBarrier, number>();
  for (const frog of frogs) {
    if (frog.barrier) counts.set(frog.barrier, (counts.get(frog.barrier) ?? 0) + 1);
  }
  let top: WeeklyReview['topBarrier'] = null;
  for (const [barrier, count] of counts) {
    if (!top || count > top.count) top = { barrier, label: FROG_TEMPLATES[barrier].label, count };
  }
  return top;
}

/**
 * «El paso de 2 minutos que más funcionó»: de los sapos comidos, aquel cuyo
 * primer paso llevó antes a terminarlo (menor tiempo entre primer paso y fin).
 */
function findBestFirstStep(frogs: ReadonlyArray<ReviewFrog>): WeeklyReview['bestFirstStep'] {
  let best: { readonly frog: ReviewFrog; readonly elapsed: number } | null = null;
  for (const frog of frogs) {
    if (frog.status !== 'done' || !frog.done_at || !frog.first_step_done_at) continue;
    const elapsed = new Date(frog.done_at).getTime() - new Date(frog.first_step_done_at).getTime();
    if (!best || elapsed < best.elapsed) best = { frog, elapsed };
  }
  return best ? { text: best.frog.first_step, frogTitle: best.frog.title } : null;
}

export function computeWeeklyReview(frogs: ReadonlyArray<ReviewFrog>, range: WeekRange): WeeklyReview {
  const inWeek = frogs.filter((f) => f.frog_date >= range.start && f.frog_date <= range.end);
  return {
    weekStart: range.start,
    weekEnd: range.end,
    named: inWeek.length,
    firstSteps: inWeek.filter((f) => f.status !== 'pending').length,
    eaten: inWeek.filter((f) => f.status === 'done').length,
    topBarrier: findTopBarrier(inWeek),
    bestFirstStep: findBestFirstStep(inWeek),
  };
}

export type PartnerFrogStatus = FrogStatus | 'none';

export interface PartnerFrogView {
  readonly status: PartnerFrogStatus;
  readonly title: string | null;
}

/** Lo que ve el partner: solo el estado, y el título solo si su dueño lo comparte. */
export function toPartnerView(frog: Pick<FrogRow, 'status' | 'title'> | null, sharesContent: boolean): PartnerFrogView {
  if (!frog) return { status: 'none', title: null };
  return { status: frog.status, title: sharesContent ? frog.title : null };
}

export const PARTNER_STATUS_LABELS: Readonly<Record<PartnerFrogStatus, string>> = {
  none: 'Sin sapo hoy',
  ...FROG_STATUS_LABELS,
};

export function buildFrogWhisperText(title: string, feeling: string): string {
  const text = `Hoy me comí el sapo: ${title.trim()}. ${feeling.trim()}`;
  return text.length <= MAX_WHISPER_LENGTH ? text : `${text.slice(0, MAX_WHISPER_LENGTH - 1)}…`;
}

export function countSteps(steps: ReadonlyArray<FrogStep>): { readonly total: number; readonly done: number } {
  return steps.reduce(
    (acc, step) => {
      const child = countSteps(step.children);
      return { total: acc.total + 1 + child.total, done: acc.done + (step.done ? 1 : 0) + child.done };
    },
    { total: 0, done: 0 }
  );
}
