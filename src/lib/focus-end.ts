import type { FocusKind, FocusStatus } from '@/lib/focus-sessions';
import { buildTargetFor, formatMinutes } from '@/lib/build-targets';

/**
 * Fin previsto de una sesión de foco con duración. Puro y apto para el cliente:
 * lo usan el cron de aviso (`src/lib/focus-end-notices.ts`) y la vista en marcha.
 * El servidor nunca cierra la sesión al llegar aquí: la cierra la persona y deja su placa.
 */

const MS_PER_MINUTE = 60_000;

/** El cron corre cada minuto; si va con retraso, un aviso de hace más de esto ya no sirve. */
export const FOCUS_END_NOTICE_WINDOW_MINUTES = 10;
const FOCUS_END_NOTICE_WINDOW_MS = FOCUS_END_NOTICE_WINDOW_MINUTES * MS_PER_MINUTE;

/** Al volver a la app mucho después del final no suena nada: el aviso ya llegó por push. */
export const FOCUS_END_CUE_LATE_TOLERANCE_MS = MS_PER_MINUTE;

export const FOCUS_END_PATH = '/focus';

export interface PlannedEndInput {
  readonly startedAt: string;
  readonly pausedMs: number;
  readonly plannedMinutes: number | null;
}

/** Inicio + pausas ya cerradas + duración. Solo es exacto mientras la sesión está en marcha. */
export function plannedEndMs({ startedAt, pausedMs, plannedMinutes }: PlannedEndInput): number | null {
  if (plannedMinutes === null) return null;
  const end = new Date(startedAt).getTime() + Number(pausedMs) + plannedMinutes * MS_PER_MINUTE;
  return Number.isFinite(end) ? end : null;
}

export interface FocusEndNoticeInput extends PlannedEndInput {
  readonly status: FocusStatus;
  readonly nowMs: number;
}

/** En marcha (no en pausa), con duración, y el final previsto cayó en los últimos 10 minutos. */
export function isFocusEndNoticeDue(input: FocusEndNoticeInput): boolean {
  if (input.status !== 'running') return false;
  const end = plannedEndMs(input);
  if (end === null) return false;
  const late = input.nowMs - end;
  return late >= 0 && late <= FOCUS_END_NOTICE_WINDOW_MS;
}

/** Cuánto se ha pasado del tiempo previsto (negativo si aún no llega); null en sesiones libres. */
export function focusEndOverrunMs(activeMs: number, plannedMinutes: number | null): number | null {
  if (plannedMinutes === null) return null;
  return activeMs - plannedMinutes * MS_PER_MINUTE;
}

export interface FocusEndCueInput {
  readonly status: FocusStatus;
  readonly overrunMs: number | null;
  readonly visible: boolean;
  readonly alreadyFired: boolean;
}

/** `play`: sonar y vibrar ahora · `mark`: recordar sin sonar (llega tarde) · `none`: nada todavía. */
export type FocusEndCueDecision = 'play' | 'mark' | 'none';

export function focusEndCueDecision({ status, overrunMs, visible, alreadyFired }: FocusEndCueInput): FocusEndCueDecision {
  if (alreadyFired || status !== 'running' || overrunMs === null || overrunMs < 0 || !visible) return 'none';
  return overrunMs <= FOCUS_END_CUE_LATE_TOLERANCE_MS ? 'play' : 'mark';
}

export interface FocusEndCopy {
  readonly title: string;
  readonly body: string;
}

export function buildFocusEndCopy(kind: FocusKind, plannedMinutes: number): FocusEndCopy {
  const target = buildTargetFor(kind);
  const ready = target.article === 'la' ? 'lista' : 'listo';
  return {
    title: 'Sesión completada',
    body: `Tu ${target.name.toLowerCase()} ya está ${ready}: ${formatMinutes(plannedMinutes)}. Toca para cerrarla y dejar tu placa.`,
  };
}
