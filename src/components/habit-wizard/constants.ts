import { CATEGORIES, type HabitCategory } from '@/lib/habit-templates';
import { WEEKDAY_INITIALS } from '@/utils/date-helpers';

export const DEFAULT_HABIT_COLOR = '#4A2E1B';

/** Indexado como `Date.getDay()`; se pinta en el orden de `WEEKDAY_ORDER` (L → D). */
export const DAY_LABELS = WEEKDAY_INITIALS;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const WEEKDAYS = [1, 2, 3, 4, 5] as const;
export const WEEKEND_DAYS = [0, 6] as const;
export const COMMON_UNITS = ['vasos', 'páginas', 'min', 'km', 'pasos', 'reps'] as const;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as HabitCategory[];
export const DAY_PRESETS = [
  { label: 'Todos', days: [...ALL_DAYS] },
  { label: 'L-V', days: [...WEEKDAYS] },
  { label: 'Fines', days: [...WEEKEND_DAYS] },
] as const;

export const WEEKLY_TARGET_OPTIONS = [1, 2, 3, 4, 5, 6, 7] as const;
export const TIMER_PRESETS = [15, 20, 30, 45, 60] as const;
