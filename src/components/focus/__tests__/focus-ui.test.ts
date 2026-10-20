import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { FocusSessionView } from '@/lib/focus-sessions';
import {
  currentFranja,
  focusClock,
  focusKindLabel,
  formatClock,
  formatDayLabel,
  formatMinutes,
  logHabitMinutes,
  publishPrivateWhisper,
  startFocus,
  updateFocus,
  fetchFocusHistory,
  viewActiveMs,
} from '@/components/focus/focus-ui';

const START = new Date(2026, 9, 20, 10, 0, 0).getTime();
const MIN = 60_000;

function view(overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, startedAt: new Date(START).toISOString(), pausedMs: 0,
    pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

describe('clock helpers', () => {
  it('computes active ms with pauses and end time', () => {
    expect(viewActiveMs(view({ pausedMs: MIN }), START + 10 * MIN)).toBe(9 * MIN);
    expect(viewActiveMs(view({ status: 'paused', pausedAt: new Date(START + 5 * MIN).toISOString() }), START + 10 * MIN)).toBe(5 * MIN);
    expect(viewActiveMs(view({ endedAt: new Date(START + 3 * MIN).toISOString() }), START + 10 * MIN)).toBe(3 * MIN);
    expect(viewActiveMs(view(), START - MIN)).toBe(0);
  });

  it('counts down planned sessions and up free ones', () => {
    expect(focusClock(view(), START + 5 * MIN)).toEqual({ seconds: 20 * 60, progress: 20, done: false });
    expect(focusClock(view(), START + 30 * MIN)).toEqual({ seconds: 0, progress: 100, done: true });
    expect(focusClock(view({ plannedMinutes: null }), START + 2 * MIN)).toEqual({ seconds: 120, progress: null, done: false });
  });

  it('formats clocks, minutes, kinds and days', () => {
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(95)).toBe('1 h 35 min');
    expect(focusKindLabel('creacion')).toBe('Estudio de artista');
    expect(focusKindLabel('nope' as FocusSessionView['kind'])).toBe('Plaza');
    expect(formatDayLabel('2026-10-20', 0)).toBe('Hoy');
    expect(formatDayLabel('2026-10-19', 1)).toBe('Ayer');
    expect(formatDayLabel('2026-10-17', 3)).toMatch(/^Sábado/);
  });

  it('picks the franja by hour', () => {
    expect(currentFranja(new Date(2026, 9, 20, 9))).toBe('DIA');
    expect(currentFranja(new Date(2026, 9, 20, 22))).toBe('NOCHE');
  });
});

describe('api helpers', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  function respond(status: number, body: unknown): void {
    fetchMock.mockResolvedValueOnce({ ok: status < 400, status, json: () => Promise.resolve(body) });
  }

  it('returns data on success and the server error otherwise', async () => {
    respond(200, { todayMinutes: 5 });
    expect(await fetchFocusHistory()).toEqual({ ok: true, status: 200, data: { todayMinutes: 5 }, error: null });
    respond(409, { error: 'Ya tienes una sesión de foco en curso', open: null });
    const conflict = await startFocus({ kind: 'lectura', plannedMinutes: 25, habitId: null });
    expect(conflict.error).toBe('Ya tienes una sesión de foco en curso');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ kind: 'lectura', plannedMinutes: 25, habitId: null });
  });

  it('uses a generic error when the body has none, and handles network errors', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: () => Promise.reject(new Error('x')) });
    expect((await updateFocus('s1', { action: 'pause' })).error).toBe('No se pudo completar');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/focus/sessions/s1');
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await updateFocus('s1', { action: 'pause' })).toEqual({ ok: false, status: 0, data: null, error: 'Sin conexión' });
  });

  it('logs habit minutes like FloatingTimer and notifies', async () => {
    const listener = vi.fn();
    globalThis.addEventListener('habits-changed', listener);
    expect(await logHabitMinutes('h1', 0)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    respond(200, {});
    expect(await logHabitMinutes('h1', 25)).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/habits/log');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ habitId: 'h1', value: 25 });
    expect(listener).toHaveBeenCalledTimes(1);
    respond(500, {});
    expect(await logHabitMinutes('h1', 25)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    globalThis.removeEventListener('habits-changed', listener);
  });

  it('publishes a private whisper with the current franja', async () => {
    respond(200, {});
    await publishPrivateWhisper('Nota', new Date(2026, 9, 20, 21));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/posts/create');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ mensaje: 'Nota', franja: 'NOCHE', is_private: true });
  });
});
