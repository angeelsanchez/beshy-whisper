import type {
  FocusHistory,
  FocusKind,
  FocusSessionView,
  UpdateFocusSessionInput,
} from '@/lib/focus-sessions';
import { isDaytimeHour } from '@/lib/theme';
import { getTodayDate } from '@/utils/date-helpers';

export const FOCUS_KIND_OPTIONS: readonly { readonly value: FocusKind; readonly label: string }[] = [
  { value: 'lectura', label: 'Lectura' },
  { value: 'estudio', label: 'Estudio' },
  { value: 'trabajo', label: 'Trabajo' },
  { value: 'creacion', label: 'Creación' },
  { value: 'otro', label: 'Otro' },
];

export const FOCUS_DURATION_OPTIONS: readonly { readonly value: number | null; readonly label: string }[] = [
  { value: 25, label: '25 min' },
  { value: 50, label: '50 min' },
  { value: 90, label: '90 min' },
  { value: null, label: 'Libre' },
];

export const DEFAULT_FOCUS_MINUTES = 25;
/** Igual que FOCUS_NOTE_MAX_LENGTH del servidor (que es quien valida de verdad). */
export const FOCUS_NOTE_MAX_LENGTH_UI = 280;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const PERCENT = 100;

export function focusKindLabel(kind: FocusKind): string {
  return FOCUS_KIND_OPTIONS.find((o) => o.value === kind)?.label ?? 'Otro';
}

/**
 * Misma fórmula que `activeElapsedMs` en `@/lib/focus-sessions` (solo pinta; el servidor
 * recalcula al terminar). No se importa de allí porque ese módulo carga el cliente service_role.
 */
export function viewActiveMs(session: FocusSessionView, nowMs: number): number {
  const end = session.endedAt ? new Date(session.endedAt).getTime() : nowMs;
  const currentPause = session.status === 'paused' && session.pausedAt ? end - new Date(session.pausedAt).getTime() : 0;
  return Math.max(0, end - new Date(session.startedAt).getTime() - session.pausedMs - currentPause);
}

export interface FocusClock {
  readonly seconds: number;
  readonly progress: number | null;
  readonly done: boolean;
}

/** Cuenta atrás para sesiones con duración; cronómetro hacia arriba para las libres. */
export function focusClock(session: FocusSessionView, nowMs: number): FocusClock {
  const elapsedSeconds = Math.floor(viewActiveMs(session, nowMs) / MS_PER_SECOND);
  if (session.plannedMinutes === null) {
    return { seconds: elapsedSeconds, progress: null, done: false };
  }
  const plannedSeconds = session.plannedMinutes * SECONDS_PER_MINUTE;
  const remaining = Math.max(0, plannedSeconds - elapsedSeconds);
  return {
    seconds: remaining,
    progress: Math.min(PERCENT, (elapsedSeconds / plannedSeconds) * PERCENT),
    done: remaining === 0,
  };
}

export function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const mins = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const secs = totalSeconds % SECONDS_PER_MINUTE;
  const mmss = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return hours > 0 ? `${hours}:${mmss}` : mmss;
}

export function formatMinutes(minutes: number): string {
  if (minutes < SECONDS_PER_MINUTE) return `${minutes} min`;
  const hours = Math.floor(minutes / SECONDS_PER_MINUTE);
  const rest = minutes % SECONDS_PER_MINUTE;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const WEEKDAY_FORMAT = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric' });

export function formatDayLabel(dateKey: string, index: number): string {
  if (index === 0) return 'Hoy';
  if (index === 1) return 'Ayer';
  const [year, month, day] = dateKey.split('-').map(Number);
  const label = WEEKDAY_FORMAT.format(new Date(year, month - 1, day));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function currentFranja(date: Date): 'DIA' | 'NOCHE' {
  return isDaytimeHour(date.getHours()) ? 'DIA' : 'NOCHE';
}

export interface FocusApiResult<T> {
  readonly ok: boolean;
  readonly status: number;
  readonly data: T | null;
  readonly error: string | null;
}

async function request<T>(url: string, init?: RequestInit): Promise<FocusApiResult<T>> {
  try {
    const res = await fetch(url, init);
    const json: unknown = await res.json().catch(() => null);
    const error = !res.ok && json && typeof json === 'object' && 'error' in json && typeof json.error === 'string'
      ? json.error
      : null;
    return { ok: res.ok, status: res.status, data: (json as T) ?? null, error: res.ok ? null : error ?? 'No se pudo completar' };
  } catch {
    return { ok: false, status: 0, data: null, error: 'Sin conexión' };
  }
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export interface FocusSessionResponse {
  readonly session: FocusSessionView;
  readonly serverNow: string;
}

export interface FocusStartConflict {
  readonly error: string;
  readonly open: FocusSessionView | null;
}

export interface StartFocusRequest {
  readonly kind: FocusKind;
  readonly plannedMinutes: number | null;
  readonly habitId: string | null;
}

export function fetchFocusHistory(): Promise<FocusApiResult<FocusHistory>> {
  return request<FocusHistory>('/api/focus/sessions', { cache: 'no-store' });
}

export function startFocus(body: StartFocusRequest): Promise<FocusApiResult<FocusSessionResponse & FocusStartConflict>> {
  return request('/api/focus/sessions', jsonInit('POST', body));
}

export function updateFocus(id: string, body: UpdateFocusSessionInput): Promise<FocusApiResult<FocusSessionResponse>> {
  return request(`/api/focus/sessions/${id}`, jsonInit('PATCH', body));
}

/** Mismo endpoint y payload que `FloatingTimer` usa para sumar minutos a un hábito de tipo tiempo. */
export async function logHabitMinutes(habitId: string, minutes: number): Promise<boolean> {
  if (minutes <= 0) return true;
  const res = await request('/api/habits/log', jsonInit('POST', { habitId, date: getTodayDate(), value: minutes }));
  if (res.ok) globalThis.dispatchEvent(new Event('habits-changed'));
  return res.ok;
}

export function publishPrivateWhisper(mensaje: string, now: Date): Promise<FocusApiResult<unknown>> {
  return request('/api/posts/create', jsonInit('POST', { mensaje, franja: currentFranja(now), is_private: true }));
}
