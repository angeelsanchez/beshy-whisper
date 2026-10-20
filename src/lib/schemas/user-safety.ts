import { z } from 'zod';

export const REPORT_REASONS = ['spam', 'acoso', 'contenido_inapropiado', 'suplantacion', 'otro'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = ['open', 'reviewed', 'actioned'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const MAX_REPORT_DETAILS_LENGTH = 500;

export const createReportSchema = z.object({
  targetUserId: z.string().uuid(),
  entryId: z.string().uuid().optional(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LENGTH).optional(),
});

export const blockUserSchema = z.object({
  targetUserId: z.string().uuid(),
});

export const userIdParamSchema = z.string().uuid();

export const adminReportsQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).default('open'),
});

export const updateReportSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(['reviewed', 'actioned']),
  hideEntry: z.boolean().default(false),
});
