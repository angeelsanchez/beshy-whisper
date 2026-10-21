import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { FocusSessionView } from '@/lib/focus-sessions';

const cues = vi.hoisted(() => ({
  playFocusChime: vi.fn(),
  vibrateFocusEnd: vi.fn(),
  readEndSoundEnabled: vi.fn(),
}));
vi.mock('@/components/focus/focus-cues', async () => {
  const actual = await vi.importActual<typeof import('@/components/focus/focus-cues')>('@/components/focus/focus-cues');
  return { ...actual, ...cues };
});

import { useFocusEndCue } from '../useFocusEndCue';

const MIN = 60_000;
const START = Date.parse('2026-10-21T10:00:00Z');
let visibility: DocumentVisibilityState = 'visible';

function session(overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, startedAt: new Date(START).toISOString(), pausedMs: 0,
    pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

function setVisibility(state: DocumentVisibilityState): void {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  cues.readEndSoundEnabled.mockReturnValue(true);
});

describe('useFocusEndCue', () => {
  it('chimes and vibrates once when the planned end is reached while visible', () => {
    const { rerender } = renderHook(({ now }) => useFocusEndCue(session(), now), { initialProps: { now: START + 24 * MIN } });
    expect(cues.playFocusChime).not.toHaveBeenCalled();
    rerender({ now: START + 25 * MIN });
    expect(cues.vibrateFocusEnd).toHaveBeenCalledTimes(1);
    expect(cues.playFocusChime).toHaveBeenCalledTimes(1);
    rerender({ now: START + 25 * MIN + 1000 });
    rerender({ now: START + 25 * MIN + 2000 });
    expect(cues.playFocusChime).toHaveBeenCalledTimes(1);
  });

  it('does not fire again for the same session after a remount (sessionStorage)', () => {
    const first = renderHook(() => useFocusEndCue(session(), START + 25 * MIN));
    first.unmount();
    renderHook(() => useFocusEndCue(session(), START + 25 * MIN + 1000));
    expect(cues.playFocusChime).toHaveBeenCalledTimes(1);
  });

  it('only vibrates when "Sonido al terminar" is off', () => {
    cues.readEndSoundEnabled.mockReturnValue(false);
    renderHook(() => useFocusEndCue(session(), START + 25 * MIN));
    expect(cues.vibrateFocusEnd).toHaveBeenCalledTimes(1);
    expect(cues.playFocusChime).not.toHaveBeenCalled();
  });

  it('waits while hidden and plays on return shortly after the end', () => {
    visibility = 'hidden';
    const { rerender } = renderHook(({ now }) => useFocusEndCue(session(), now), { initialProps: { now: START + 25 * MIN } });
    expect(cues.playFocusChime).not.toHaveBeenCalled();
    act(() => setVisibility('visible'));
    rerender({ now: START + 25 * MIN + 30_000 });
    expect(cues.playFocusChime).toHaveBeenCalledTimes(1);
  });

  it('stays silent when coming back long after the end, and never fires again', () => {
    const { rerender } = renderHook(({ now }) => useFocusEndCue(session(), now), { initialProps: { now: START + 40 * MIN } });
    rerender({ now: START + 40 * MIN + 1000 });
    expect(cues.playFocusChime).not.toHaveBeenCalled();
    expect(cues.vibrateFocusEnd).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('beshy-focus-end-cued')).toContain('s1');
  });

  it('ignores free, paused and missing sessions', () => {
    renderHook(() => useFocusEndCue(session({ plannedMinutes: null }), START + 25 * MIN));
    renderHook(() => useFocusEndCue(session({ id: 's2', status: 'paused', pausedAt: new Date(START + 26 * MIN).toISOString() }), START + 26 * MIN));
    renderHook(() => useFocusEndCue(null, START + 25 * MIN));
    expect(cues.playFocusChime).not.toHaveBeenCalled();
    expect(cues.vibrateFocusEnd).not.toHaveBeenCalled();
  });
});
