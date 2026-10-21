import { z } from 'zod';
import type { HabitWizardData, InitialHabitData } from '@/components/habit-wizard/types';
import type { HabitCategory } from '@/lib/habit-templates';

/** Un hábito que no se pudo crear por el cupo del plan se guarda para recuperarlo tras mejorar. */
export const HABIT_DRAFT_KEY_PREFIX = 'beshy:habit-draft:';
export const HABIT_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const MAX_NAME_LENGTH = 100;
const MAX_TEXT_LENGTH = 500;
const MAX_WEEKDAY_INDEX = 6;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const CATEGORY_VALUES = ['health', 'mind', 'productivity', 'wellness', 'social', 'creativity'] as const satisfies readonly HabitCategory[];

const habitDraftDataSchema = z.object({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  description: z.string().max(MAX_TEXT_LENGTH),
  trackingType: z.enum(['binary', 'quantity', 'timer']),
  targetValue: z.number().positive().optional(),
  unit: z.string().max(MAX_TEXT_LENGTH).optional(),
  frequencyMode: z.enum(['specific_days', 'weekly_count']),
  targetDays: z.array(z.number().int().min(0).max(MAX_WEEKDAY_INDEX)).min(1),
  weeklyTarget: z.number().int().positive().optional(),
  color: z.string().regex(HEX_COLOR),
  icon: z.string().max(MAX_TEXT_LENGTH).optional(),
  category: z.enum(CATEGORY_VALUES).optional(),
  reminderTime: z.string().regex(TIME_OF_DAY).optional(),
  hasProgression: z.boolean().optional(),
  ifThenCue: z.string().max(MAX_TEXT_LENGTH).optional(),
  ifThenAction: z.string().max(MAX_TEXT_LENGTH).optional(),
});

const storedHabitDraftSchema = z.object({
  savedAt: z.number(),
  data: habitDraftDataSchema,
});

export function habitDraftKey(owner: string): string {
  return `${HABIT_DRAFT_KEY_PREFIX}${owner}`;
}

function getStorage(): Storage | null {
  // On the server `window` is undefined and on a locked-down browser the getter throws: both mean "no storage".
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveHabitDraft(owner: string, data: HabitWizardData, now: number = Date.now()): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(habitDraftKey(owner), JSON.stringify({ savedAt: now, data }));
    return true;
  } catch {
    return false;
  }
}

export function clearHabitDraft(owner: string): void {
  try {
    getStorage()?.removeItem(habitDraftKey(owner));
  } catch {
    // Storage blocked: nothing to clear.
  }
}

/** Borrador válido y reciente del usuario, o `null`. Uno caducado o corrupto se borra. */
export function readHabitDraft(owner: string, now: number = Date.now()): HabitWizardData | null {
  const storage = getStorage();
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(habitDraftKey(owner));
  } catch {
    return null;
  }
  if (!raw) return null;

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    clearHabitDraft(owner);
    return null;
  }
  const parsed = storedHabitDraftSchema.safeParse(json);
  if (!parsed.success || now - parsed.data.savedAt > HABIT_DRAFT_MAX_AGE_MS) {
    clearHabitDraft(owner);
    return null;
  }
  return parsed.data.data;
}

/** El borrador en el formato que el asistente acepta como datos iniciales. */
export function habitDraftToInitialData(data: HabitWizardData): InitialHabitData {
  return {
    name: data.name,
    description: data.description || null,
    tracking_type: data.trackingType,
    target_value: data.targetValue ?? null,
    unit: data.unit ?? null,
    frequency_mode: data.frequencyMode,
    target_days: [...data.targetDays],
    weekly_target: data.weeklyTarget ?? null,
    color: data.color,
    icon: data.icon ?? null,
    category: data.category ?? null,
    reminder_time: data.reminderTime ?? null,
    has_progression: data.hasProgression ?? false,
    if_then_cue: data.ifThenCue ?? null,
    if_then_action: data.ifThenAction ?? null,
  };
}
