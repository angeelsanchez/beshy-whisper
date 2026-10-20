import { z } from 'zod';
import { FROG_BARRIERS } from '@/data/frog-templates';
import {
  FROG_ACTIONS,
  FROG_FEELING_MAX,
  FROG_STEP_MAX,
  FROG_TITLE_MAX,
  MAX_STEPS_PER_REQUEST,
  FROG_HISTORY_PAGE_SIZE,
  isMorningNudgeTime,
  isValidDateString,
} from '@/lib/frogs';

const trimmed = (max: number): z.ZodString => z.string().trim().min(1).max(max);

export const frogBarrierSchema = z.enum(FROG_BARRIERS);

export const createFrogSchema = z.object({
  title: trimmed(FROG_TITLE_MAX),
  firstStep: trimmed(FROG_STEP_MAX),
  barrier: frogBarrierSchema.nullable().optional(),
  forDate: z.enum(['today', 'tomorrow']).default('today'),
});

export const updateFrogSchema = z
  .object({
    title: trimmed(FROG_TITLE_MAX).optional(),
    firstStep: trimmed(FROG_STEP_MAX).optional(),
    barrier: frogBarrierSchema.nullable().optional(),
    action: z.enum(FROG_ACTIONS).optional(),
    feeling: z.string().trim().max(FROG_FEELING_MAX).nullable().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Nada que actualizar',
  });

export const createFrogStepsSchema = z.object({
  parentId: z.string().uuid().nullable().default(null),
  texts: z.array(trimmed(FROG_STEP_MAX)).min(1).max(MAX_STEPS_PER_REQUEST),
});

export const updateFrogStepSchema = z
  .object({
    text: trimmed(FROG_STEP_MAX).optional(),
    done: z.boolean().optional(),
  })
  .refine((data) => data.text !== undefined || data.done !== undefined, { message: 'Nada que actualizar' });

export const frogIdParamSchema = z.object({ frogId: z.string().uuid() });

export const frogStepParamsSchema = z.object({ frogId: z.string().uuid(), stepId: z.string().uuid() });

export const frogTemplatesQuerySchema = z.object({ barrier: frogBarrierSchema.optional() });

export const frogHistoryQuerySchema = z.object({
  before: z.string().refine(isValidDateString, 'Fecha inválida').optional(),
  limit: z.coerce.number().int().min(1).max(FROG_HISTORY_PAGE_SIZE).default(FROG_HISTORY_PAGE_SIZE),
});

export const frogReminderSchema = z.object({
  enabled: z.boolean(),
  time: z.string().refine(isMorningNudgeTime, 'Elige una hora entre las 05:00 y las 12:59'),
});

export const createFrogShareSchema = z.object({ partnerId: z.string().uuid() });

export const updateFrogShareSchema = z
  .object({
    action: z.enum(['accept']).optional(),
    sharesContent: z.boolean().optional(),
  })
  .refine((data) => data.action !== undefined || data.sharesContent !== undefined, { message: 'Nada que actualizar' });
