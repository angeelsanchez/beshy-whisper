import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const logger = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger }));

import {
  FOCUS_END_CUED_KEY,
  FOCUS_END_SOUND_KEY,
  hasCuedSession,
  playFocusChime,
  prefersReducedMotion,
  readEndSoundEnabled,
  readWakeLockPreference,
  rememberCuedSession,
  vibrateFocusEnd,
  writeEndSoundEnabled,
  writeWakeLockPreference,
} from '../focus-cues';

function fakeAudio() {
  const ramps: number[][] = [];
  const oscillator = {
    type: '', onended: null as null | (() => void),
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn(), start: vi.fn(), stop: vi.fn(),
  };
  const gain = {
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: (v: number, t: number) => ramps.push([v, t]) },
    connect: vi.fn(),
  };
  const context = {
    currentTime: 1,
    destination: {},
    createOscillator: () => oscillator,
    createGain: () => gain,
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const Ctor = vi.fn(function AudioContextMock() { return context; });
  return { Ctor, context, oscillator, ramps };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('preferences', () => {
  it('sound is on by default and can be turned off', () => {
    expect(readEndSoundEnabled()).toBe(true);
    writeEndSoundEnabled(false);
    expect(localStorage.getItem(FOCUS_END_SOUND_KEY)).toBe('off');
    expect(readEndSoundEnabled()).toBe(false);
    writeEndSoundEnabled(true);
    expect(readEndSoundEnabled()).toBe(true);
  });

  it('wake lock is off by default', () => {
    expect(readWakeLockPreference()).toBe(false);
    writeWakeLockPreference(true);
    expect(readWakeLockPreference()).toBe(true);
  });

  it('falls back to defaults when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readEndSoundEnabled()).toBe(true);
    expect(() => writeEndSoundEnabled(false)).not.toThrow();
    expect(hasCuedSession('s1')).toBe(false);
    expect(() => rememberCuedSession('s1')).not.toThrow();
  });
});

describe('cued sessions', () => {
  it('remembers ids once and keeps only the latest ones', () => {
    rememberCuedSession('s1');
    rememberCuedSession('s1');
    expect(hasCuedSession('s1')).toBe(true);
    expect(hasCuedSession('s2')).toBe(false);
    for (let i = 0; i < 25; i++) rememberCuedSession(`x${i}`);
    expect(hasCuedSession('s1')).toBe(false);
    expect(JSON.parse(sessionStorage.getItem(FOCUS_END_CUED_KEY) ?? '[]')).toHaveLength(20);
  });

  it('ignores corrupt stored values', () => {
    sessionStorage.setItem(FOCUS_END_CUED_KEY, '{"a":1}');
    expect(hasCuedSession('a')).toBe(false);
    sessionStorage.setItem(FOCUS_END_CUED_KEY, '["a", 3]');
    expect(hasCuedSession('a')).toBe(true);
  });
});

describe('vibration', () => {
  it('vibrates once with a short pattern when allowed', () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { vibrate });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(prefersReducedMotion()).toBe(false);
    expect(vibrateFocusEnd()).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([200]);
  });

  it('does not vibrate with reduced motion or without support', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(vibrateFocusEnd()).toBe(false);
    vi.stubGlobal('matchMedia', undefined);
    vi.stubGlobal('navigator', {});
    expect(vibrateFocusEnd()).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('chime', () => {
  it('plays one soft ~400 ms sine and closes the context after', () => {
    const audio = fakeAudio();
    vi.stubGlobal('AudioContext', audio.Ctor);
    expect(playFocusChime()).toBe(true);
    expect(audio.oscillator.type).toBe('sine');
    expect(audio.oscillator.start).toHaveBeenCalledWith(1);
    expect(audio.oscillator.stop).toHaveBeenCalledWith(1.4);
    expect(audio.ramps[1]).toEqual([0.0001, 1.4]);
    audio.oscillator.onended?.();
    expect(audio.context.close).toHaveBeenCalled();
  });

  it('uses the webkit prefix and reports missing support or failures', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(playFocusChime()).toBe(false);
    const audio = fakeAudio();
    vi.stubGlobal('webkitAudioContext', audio.Ctor);
    expect(playFocusChime()).toBe(true);
    vi.stubGlobal('webkitAudioContext', vi.fn(function Broken() { throw new Error('no audio'); }));
    expect(playFocusChime()).toBe(false);
    vi.stubGlobal('webkitAudioContext', vi.fn(function Broken() { throw 'raw'; }));
    expect(playFocusChime()).toBe(false);
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });
});
