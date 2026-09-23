import {
  MORNING_REMINDER_START, MORNING_REMINDER_END,
  AFTERNOON_REMINDER_START, AFTERNOON_REMINDER_END,
  NIGHT_REMINDER_START, NIGHT_REMINDER_END,
} from '@/lib/constants';
import type { StreakStatus } from '@/utils/streak-helpers';

export const REMINDER_SLOTS = ['morning', 'afternoon', 'night'] as const;
export type ReminderSlot = (typeof REMINDER_SLOTS)[number];

export const DEFAULT_REMINDER_SLOT: ReminderSlot = 'night';

export interface ReminderSlotConfig {
  readonly slot: ReminderSlot;
  readonly label: string;
  readonly time: string;
  readonly start: number;
  readonly end: number;
  readonly franja: 'DIA' | 'NOCHE';
}

export const REMINDER_SLOT_CONFIG: Readonly<Record<ReminderSlot, ReminderSlotConfig>> = {
  morning: { slot: 'morning', label: 'Mañana', time: '10:00', start: MORNING_REMINDER_START, end: MORNING_REMINDER_END, franja: 'DIA' },
  afternoon: { slot: 'afternoon', label: 'Tarde', time: '15:00', start: AFTERNOON_REMINDER_START, end: AFTERNOON_REMINDER_END, franja: 'DIA' },
  night: { slot: 'night', label: 'Noche', time: '21:30', start: NIGHT_REMINDER_START, end: NIGHT_REMINDER_END, franja: 'NOCHE' },
};

export function isReminderSlot(value: unknown): value is ReminderSlot {
  return typeof value === 'string' && (REMINDER_SLOTS as readonly string[]).includes(value);
}

export function resolveReminderSlot(value: unknown): ReminderSlot {
  return isReminderSlot(value) ? value : DEFAULT_REMINDER_SLOT;
}

export function isInReminderSlot(slot: ReminderSlot, minutesOfDay: number): boolean {
  const config = REMINDER_SLOT_CONFIG[slot];
  return minutesOfDay >= config.start && minutesOfDay < config.end;
}

export interface ReminderCopy {
  readonly title: string;
  readonly body: string;
}

const GRACE_NOTE = ' Ayer fue tu día de descanso; si te apetece, hoy continúas.';

/**
 * Copy deliberately free of loss framing ("vas a perder tu racha"): self-attributed
 * breaks drive abandonment (Silverman & Barasch 2023), so the reminder invites
 * rather than warns, and never quotes the streak number.
 */
export function buildDailyReminderCopy(slot: ReminderSlot, streakStatus: StreakStatus): ReminderCopy {
  const franja = REMINDER_SLOT_CONFIG[slot].franja;
  const base: ReminderCopy = franja === 'DIA'
    ? { title: '☀️ Tu whisper de hoy', body: 'Un par de líneas sobre cómo va tu día. Sin prisa.' }
    : { title: '🌙 Tu whisper de noche', body: 'Vacía lo que pesa antes de dormir. Dos líneas bastan.' };

  if (streakStatus !== 'grace_used') return base;
  return { title: base.title, body: `${base.body}${GRACE_NOTE}` };
}
