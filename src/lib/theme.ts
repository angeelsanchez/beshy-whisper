export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 18;
export const THEME_STORAGE_KEY = 'beshy-theme';

export type ThemeName = 'day' | 'night';

export function isDaytimeHour(hour: number): boolean {
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR;
}

export function themeForHour(hour: number): ThemeName {
  return isDaytimeHour(hour) ? 'day' : 'night';
}

export function resolveInitialTheme(stored: string | null, hour: number): ThemeName {
  return stored === 'day' || stored === 'night' ? stored : themeForHour(hour);
}

// Runs in <head> before hydration, so it must be plain ES5 that mirrors resolveInitialTheme.
export function buildThemeClassScript(fontClass: string): string {
  return `
    var stored = null;
    try { stored = localStorage.getItem('${THEME_STORAGE_KEY}'); } catch (e) {}
    var hour = new Date().getHours();
    var theme = stored === 'day' || stored === 'night'
      ? stored
      : (hour >= ${DAY_START_HOUR} && hour < ${NIGHT_START_HOUR} ? 'day' : 'night');
    document.documentElement.className = ${JSON.stringify(fontClass)} + ' ' + theme + '-theme';
  `;
}
