export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 18;
export const THEME_STORAGE_KEY = 'beshy-theme';

export const THEME_CHANGED_KEY = 'beshy-theme-changed';

export type ThemeName = 'day' | 'night';
export type ThemePreference = ThemeName | 'auto';

export const THEME_PREFERENCE_OPTIONS: readonly { readonly value: ThemePreference; readonly label: string }[] = [
  { value: 'auto', label: 'Automático' },
  { value: 'day', label: 'Día' },
  { value: 'night', label: 'Noche' },
];

export function parseThemePreference(stored: string | null): ThemePreference {
  return stored === 'day' || stored === 'night' ? stored : 'auto';
}

export function resolveTheme(preference: ThemePreference, hour: number): ThemeName {
  return preference === 'auto' ? themeForHour(hour) : preference;
}

export function applyThemeClass(element: { className: string }, theme: ThemeName): void {
  const rest = element.className.replace(/\b(day|night)-theme\b/g, '').replace(/\s+/g, ' ').trim();
  const next = rest ? `${rest} ${theme}-theme` : `${theme}-theme`;
  if (next !== element.className) element.className = next;
}

export function isDaytimeHour(hour: number): boolean {
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR;
}

export function themeForHour(hour: number): ThemeName {
  return isDaytimeHour(hour) ? 'day' : 'night';
}

export function resolveInitialTheme(stored: string | null, hour: number): ThemeName {
  return resolveTheme(parseThemePreference(stored), hour);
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
