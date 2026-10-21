import { describe, it, expect } from 'vitest';
import {
  FOCUS_END_CUE_LATE_TOLERANCE_MS,
  FOCUS_END_NOTICE_WINDOW_MINUTES,
  buildFocusEndCopy,
  focusEndCueDecision,
  focusEndOverrunMs,
  isFocusEndNoticeDue,
  plannedEndMs,
} from '@/lib/focus-end';

const MIN = 60_000;
const START = '2026-10-21T10:00:00.000Z';
const START_MS = Date.parse(START);

describe('plannedEndMs', () => {
  it('adds closed pauses and the planned duration to the start', () => {
    expect(plannedEndMs({ startedAt: START, pausedMs: 2 * MIN, plannedMinutes: 25 })).toBe(START_MS + 27 * MIN);
  });

  it('is null for free sessions and invalid dates', () => {
    expect(plannedEndMs({ startedAt: START, pausedMs: 0, plannedMinutes: null })).toBeNull();
    expect(plannedEndMs({ startedAt: 'nope', pausedMs: 0, plannedMinutes: 25 })).toBeNull();
  });
});

describe('isFocusEndNoticeDue', () => {
  const base = { startedAt: START, pausedMs: 0, plannedMinutes: 25, status: 'running' as const };

  it('is due from the planned end until the notice window closes', () => {
    expect(isFocusEndNoticeDue({ ...base, nowMs: START_MS + 25 * MIN })).toBe(true);
    expect(isFocusEndNoticeDue({ ...base, nowMs: START_MS + (25 + FOCUS_END_NOTICE_WINDOW_MINUTES) * MIN })).toBe(true);
  });

  it('is not due before the end, after the window, while paused or without a duration', () => {
    expect(isFocusEndNoticeDue({ ...base, nowMs: START_MS + 25 * MIN - 1 })).toBe(false);
    expect(isFocusEndNoticeDue({ ...base, nowMs: START_MS + (26 + FOCUS_END_NOTICE_WINDOW_MINUTES) * MIN })).toBe(false);
    expect(isFocusEndNoticeDue({ ...base, status: 'paused', nowMs: START_MS + 26 * MIN })).toBe(false);
    expect(isFocusEndNoticeDue({ ...base, plannedMinutes: null, nowMs: START_MS + 26 * MIN })).toBe(false);
  });

  it('moves the end by the time spent paused', () => {
    expect(isFocusEndNoticeDue({ ...base, pausedMs: 5 * MIN, nowMs: START_MS + 26 * MIN })).toBe(false);
    expect(isFocusEndNoticeDue({ ...base, pausedMs: 5 * MIN, nowMs: START_MS + 31 * MIN })).toBe(true);
  });
});

describe('focusEndOverrunMs', () => {
  it('is the active time past the planned duration, or null without one', () => {
    expect(focusEndOverrunMs(24 * MIN, 25)).toBe(-MIN);
    expect(focusEndOverrunMs(26 * MIN, 25)).toBe(MIN);
    expect(focusEndOverrunMs(26 * MIN, null)).toBeNull();
  });
});

describe('focusEndCueDecision', () => {
  const base = { status: 'running' as const, overrunMs: 0, visible: true, alreadyFired: false };

  it('plays right at the end while visible', () => {
    expect(focusEndCueDecision(base)).toBe('play');
    expect(focusEndCueDecision({ ...base, overrunMs: FOCUS_END_CUE_LATE_TOLERANCE_MS })).toBe('play');
  });

  it('only marks the session when the app comes back long after the end', () => {
    expect(focusEndCueDecision({ ...base, overrunMs: FOCUS_END_CUE_LATE_TOLERANCE_MS + 1 })).toBe('mark');
  });

  it('does nothing before the end, hidden, paused, free, or already fired', () => {
    expect(focusEndCueDecision({ ...base, overrunMs: -1 })).toBe('none');
    expect(focusEndCueDecision({ ...base, visible: false })).toBe('none');
    expect(focusEndCueDecision({ ...base, status: 'paused' })).toBe('none');
    expect(focusEndCueDecision({ ...base, overrunMs: null })).toBe('none');
    expect(focusEndCueDecision({ ...base, alreadyFired: true })).toBe('none');
  });
});

describe('copy', () => {
  it('names the building with the right gender and the planned minutes', () => {
    expect(buildFocusEndCopy('lectura', 25)).toEqual({
      title: 'Sesión completada',
      body: 'Tu biblioteca ya está lista: 25 min. Toca para cerrarla y dejar tu placa.',
    });
    expect(buildFocusEndCopy('trabajo', 90).body).toBe('Tu taller ya está listo: 1 h 30 min. Toca para cerrarla y dejar tu placa.');
  });
});
