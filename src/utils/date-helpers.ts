import { WEEK_STARTS_ON } from '@/lib/constants';

const DAYS_PER_WEEK = 7;

/** Iniciales de los días indexadas como `Date.getDay()` (0 = domingo). Para pintar en orden, usar `WEEKDAY_ORDER`. */
export const WEEKDAY_INITIALS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'] as const;

/** Índices de `Date.getDay()` en el orden en que se muestra la semana (L → D). */
export const WEEKDAY_ORDER: readonly number[] = Array.from(
  { length: DAYS_PER_WEEK },
  (_, offset) => (WEEK_STARTS_ON + offset) % DAYS_PER_WEEK,
);

export function getTodayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Días transcurridos desde el inicio de la semana (0 el lunes, 6 el domingo). */
export function daysSinceWeekStart(date: Date): number {
  return (date.getDay() - WEEK_STARTS_ON + DAYS_PER_WEEK) % DAYS_PER_WEEK;
}

/** Medianoche local del primer día de la semana que contiene `date`. */
export function getStartOfWeek(date: Date): Date {
  const start = new Date(date);
  start.setDate(start.getDate() - daysSinceWeekStart(start));
  start.setHours(0, 0, 0, 0);
  return start;
}

/** Semana local [inicio, fin) que contiene `date`; `end` es exclusivo. */
export function getWeekBounds(date: Date): { readonly start: Date; readonly end: Date } {
  const start = getStartOfWeek(date);
  const end = new Date(start);
  end.setDate(start.getDate() + DAYS_PER_WEEK);
  return { start, end };
}

/** Ordena índices de `Date.getDay()` según el orden de la semana (L → D). */
export function sortWeekdays(days: readonly number[]): number[] {
  return [...days].sort((a, b) => WEEKDAY_ORDER.indexOf(a) - WEEKDAY_ORDER.indexOf(b));
}
