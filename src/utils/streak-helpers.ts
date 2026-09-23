export const STREAK_GRACE_DAYS_PER_WEEK = 1;
export const BROKEN_STREAK_LOOKBACK_DAYS = 30;

const DAYS_PER_WEEK = 7;
const SUNDAY_INDEX = 0;

export type StreakStatus = 'none' | 'active' | 'grace_used' | 'broken';

export interface StreakResult {
  readonly streak: number;
  readonly status: StreakStatus;
  readonly startDate: string | null;
  readonly graceDates: readonly string[];
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function weekKey(date: Date): string {
  const dayIndex = date.getDay();
  const daysSinceMonday = dayIndex === SUNDAY_INDEX ? DAYS_PER_WEEK - 1 : dayIndex - 1;
  return toLocalDateKey(addDays(date, -daysSinceMonday));
}

function hasRecentActivity(activeDates: ReadonlySet<string>, today: Date): boolean {
  for (let offset = 0; offset <= BROKEN_STREAK_LOOKBACK_DAYS; offset++) {
    if (activeDates.has(toLocalDateKey(addDays(today, -offset)))) return true;
  }
  return false;
}

function earliestDate(activeDates: ReadonlySet<string>): string {
  let earliest = '';
  for (const key of activeDates) {
    if (earliest === '' || key < earliest) earliest = key;
  }
  return earliest;
}

/**
 * A day counts when the user wrote at least one whisper. Today never breaks the
 * streak (it is still in progress). Each Monday–Sunday week can absorb one
 * missed day ("día de gracia") without resetting, following the streak-repair
 * findings in Silverman & Barasch (2023): repairable breaks keep people going,
 * hard resets trigger abandonment.
 */
export function computeSilentStreak(activeDates: ReadonlySet<string>, now: Date): StreakResult {
  const today = startOfLocalDay(now);

  if (activeDates.size === 0) {
    return { streak: 0, status: 'none', startDate: null, graceDates: [] };
  }

  const oldest = earliestDate(activeDates);
  const graceUsedWeeks = new Map<string, number>();
  const graceDates: string[] = [];
  let streak = 0;
  let startDate: string | null = null;

  let cursor = activeDates.has(toLocalDateKey(today)) ? today : addDays(today, -1);

  while (toLocalDateKey(cursor) >= oldest) {
    const key = toLocalDateKey(cursor);
    if (activeDates.has(key)) {
      streak++;
      startDate = key;
    } else {
      const week = weekKey(cursor);
      const used = graceUsedWeeks.get(week) ?? 0;
      if (used >= STREAK_GRACE_DAYS_PER_WEEK) break;
      graceUsedWeeks.set(week, used + 1);
      graceDates.push(key);
    }
    cursor = addDays(cursor, -1);
  }

  const effectiveGraces = startDate === null
    ? []
    : graceDates.filter(date => date > (startDate as string));

  if (streak === 0) {
    return {
      streak: 0,
      status: hasRecentActivity(activeDates, today) ? 'broken' : 'none',
      startDate: null,
      graceDates: [],
    };
  }

  const wroteToday = activeDates.has(toLocalDateKey(today));
  const yesterdayKey = toLocalDateKey(addDays(today, -1));
  const status: StreakStatus = !wroteToday && effectiveGraces.includes(yesterdayKey) ? 'grace_used' : 'active';

  return { streak, status, startDate, graceDates: effectiveGraces };
}

export function buildActiveDateSet(isoDates: ReadonlyArray<string>): Set<string> {
  const result = new Set<string>();
  for (const iso of isoDates) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) result.add(toLocalDateKey(parsed));
  }
  return result;
}

export function getStreakGuidance(result: StreakResult): string | null {
  if (result.status === 'grace_used') {
    return 'Ayer fue tu día de descanso de la semana y tu racha sigue intacta. Si hoy escribes, continúa.';
  }
  if (result.status === 'broken') {
    return 'Hay semanas que se complican, y es normal. Lo que escribiste sigue aquí: hoy puede ser el primer día de un nuevo capítulo.';
  }
  return null;
}
