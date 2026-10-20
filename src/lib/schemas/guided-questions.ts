import { z } from 'zod';
import {
  MAX_CUSTOM_GUIDED_QUESTIONS,
  MAX_GUIDED_LINES,
  MAX_GUIDED_PROMPT_LENGTH,
  MIN_GUIDED_LINES,
} from '@/lib/guided-entry';

const SINGLE_LINE_PATTERN = /^[^\r\n]*$/;

export const guidedQuestionSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, 'La pregunta no puede estar vacía')
    .max(MAX_GUIDED_PROMPT_LENGTH, `Máximo ${MAX_GUIDED_PROMPT_LENGTH} caracteres`)
    .regex(SINGLE_LINE_PATTERN, 'La pregunta debe ocupar una sola línea'),
  lines: z.number().int().min(MIN_GUIDED_LINES).max(MAX_GUIDED_LINES),
});

export const updateGuidedQuestionsSchema = z.object({
  franja: z.enum(['DIA', 'NOCHE']),
  questions: z.array(guidedQuestionSchema).max(MAX_CUSTOM_GUIDED_QUESTIONS),
});

export type UpdateGuidedQuestionsInput = z.infer<typeof updateGuidedQuestionsSchema>;
