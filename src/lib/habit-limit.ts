import { z } from 'zod';

export const HABIT_LIMIT_ENDPOINT = '/api/habits/limit';

/** Cupo de hábitos activos del usuario. `max: null` = sin límite de plan (Pro, Plus antiguo). */
export interface HabitLimitStatus {
  readonly active: number;
  readonly max: number | null;
}

const habitLimitStatusSchema = z.object({
  active: z.number().int().min(0),
  max: z.number().int().min(0).nullable(),
});

export function parseHabitLimitStatus(body: unknown): HabitLimitStatus | null {
  const parsed = habitLimitStatusSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

/** El plan no admite otro hábito activo. `activeCount` permite usar la lista viva en vez del recuento del servidor. */
export function isHabitLimitReached(status: HabitLimitStatus | null, activeCount?: number): boolean {
  if (!status || status.max === null) return false;
  return (activeCount ?? status.active) >= status.max;
}

/** Titular de la hoja: dice qué ha pasado (un cupo), no "esta función es de pago". */
export function getHabitLimitTitle(max: number | null): string {
  if (max === null) return 'Has llegado al límite de hábitos activos';
  return `Has llegado a ${max} ${max === 1 ? 'hábito activo' : 'hábitos activos'}`;
}

export function getHabitLimitMessage(max: number | null): string {
  const quota = max === null ? 'Tu plan no admite más hábitos activos' : `Tu plan permite ${max} ${max === 1 ? 'hábito activo' : 'hábitos activos'}`;
  return `${quota}. Archiva uno o mejora tu plan para crear otro.`;
}

/** Límite del plan para JSON: `Infinity` no se serializa. */
export function toLimitMax(maxActiveHabits: number): number | null {
  return Number.isFinite(maxActiveHabits) ? maxActiveHabits : null;
}
