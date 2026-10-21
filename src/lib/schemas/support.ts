import { z } from 'zod';

export const SUPPORT_CATEGORIES = ['billing', 'bug', 'privacy', 'withdrawal', 'other'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_STATUSES = ['open', 'answered', 'closed'] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const MAX_SUPPORT_MESSAGE_LENGTH = 4000;
export const MAX_SUPPORT_EMAIL_LENGTH = 255;
const MAX_RECAPTCHA_TOKEN_LENGTH = 4096;

/** El email es opcional en el schema: la ruta lo exige solo a quien no tiene sesión. */
export const supportMessageSchema = z.object({
  category: z.enum(SUPPORT_CATEGORIES),
  message: z.string().trim().min(1).max(MAX_SUPPORT_MESSAGE_LENGTH),
  email: z.string().trim().toLowerCase().email().max(MAX_SUPPORT_EMAIL_LENGTH).optional(),
  token: z.string().min(1).max(MAX_RECAPTCHA_TOKEN_LENGTH),
});

export type SupportMessageInput = z.infer<typeof supportMessageSchema>;

export const adminSupportQuerySchema = z.object({
  status: z.enum(SUPPORT_STATUSES).default('open'),
});

export const updateSupportMessageSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['answered', 'closed']),
});
