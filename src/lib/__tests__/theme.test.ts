import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyThemeClass,
  buildThemeClassScript,
  parseThemePreference,
  resolveTheme,
  THEME_CHANGED_KEY,
  THEME_PREFERENCE_OPTIONS,
  DAY_START_HOUR,
  isDaytimeHour,
  NIGHT_START_HOUR,
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  themeForHour,
} from '../theme';

function runBootstrap(stored: string | null, hour: number): string {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 15, hour, 30));
  const documentElement = { className: '' };
  const localStorage = { getItem: (key: string) => (key === THEME_STORAGE_KEY ? stored : null) };
  new Function('document', 'localStorage', buildThemeClassScript('font-x'))({ documentElement }, localStorage);
  return documentElement.className;
}

describe('theme hours', () => {
  it('treats the day window as inclusive start and exclusive end', () => {
    expect(isDaytimeHour(DAY_START_HOUR - 1)).toBe(false);
    expect(isDaytimeHour(DAY_START_HOUR)).toBe(true);
    expect(isDaytimeHour(NIGHT_START_HOUR - 1)).toBe(true);
    expect(isDaytimeHour(NIGHT_START_HOUR)).toBe(false);
  });

  it('maps hours to theme names', () => {
    expect(themeForHour(12)).toBe('day');
    expect(themeForHour(23)).toBe('night');
    expect(themeForHour(0)).toBe('night');
  });
});

describe('resolveInitialTheme', () => {
  it('honours an explicit stored preference over the clock', () => {
    expect(resolveInitialTheme('day', 23)).toBe('day');
    expect(resolveInitialTheme('night', 12)).toBe('night');
  });

  it('falls back to the clock for auto, empty or unknown values', () => {
    expect(resolveInitialTheme('auto', 12)).toBe('day');
    expect(resolveInitialTheme(null, 22)).toBe('night');
    expect(resolveInitialTheme('<script>', 12)).toBe('day');
  });
});

describe('buildThemeClassScript', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('applies the stored theme even when the clock says otherwise', () => {
    expect(runBootstrap('day', 23)).toBe('font-x day-theme');
    expect(runBootstrap('night', 12)).toBe('font-x night-theme');
  });

  it('uses the clock when the preference is auto or missing', () => {
    expect(runBootstrap('auto', 12)).toBe('font-x day-theme');
    expect(runBootstrap(null, 22)).toBe('font-x night-theme');
  });

  it('escapes the font class so it cannot break out of the script', () => {
    const script = buildThemeClassScript('a"b');
    expect(script).toContain('"a\\"b"');
  });

  it('does not throw when localStorage is unavailable', () => {
    const documentElement = { className: '' };
    const brokenStorage = { getItem: () => { throw new Error('blocked'); } };
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0));
    new Function('document', 'localStorage', buildThemeClassScript('f'))({ documentElement }, brokenStorage);
    expect(documentElement.className).toBe('f day-theme');
  });
});

describe('theme preference', () => {
  it('parses only day and night, everything else means automatic', () => {
    expect(parseThemePreference('day')).toBe('day');
    expect(parseThemePreference('night')).toBe('night');
    expect(parseThemePreference('auto')).toBe('auto');
    expect(parseThemePreference(null)).toBe('auto');
    expect(parseThemePreference('<script>')).toBe('auto');
  });

  it('resolves a manual choice ignoring the clock and auto by the clock', () => {
    expect(resolveTheme('night', 12)).toBe('night');
    expect(resolveTheme('day', 23)).toBe('day');
    expect(resolveTheme('auto', 12)).toBe('day');
    expect(resolveTheme('auto', 23)).toBe('night');
  });

  it('offers automatic, day and night in that order', () => {
    expect(THEME_PREFERENCE_OPTIONS.map((option) => option.value)).toEqual(['auto', 'day', 'night']);
    expect(THEME_PREFERENCE_OPTIONS.map((option) => option.label)).toEqual(['Automático', 'Día', 'Noche']);
  });

  it('exposes the cross-tab broadcast key', () => {
    expect(THEME_CHANGED_KEY).toBe('beshy-theme-changed');
  });
});

describe('applyThemeClass', () => {
  it('replaces the previous theme class and keeps the rest', () => {
    const element = { className: 'font-a day-theme extra' };
    applyThemeClass(element, 'night');
    expect(element.className).toBe('font-a extra night-theme');
  });

  it('adds the class when there is none', () => {
    const element = { className: '' };
    applyThemeClass(element, 'day');
    expect(element.className).toBe('day-theme');
  });

  it('is idempotent', () => {
    const element = { className: 'font-a night-theme' };
    applyThemeClass(element, 'night');
    expect(element.className).toBe('font-a night-theme');
  });
});
