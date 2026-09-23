import { z } from 'zod';

const REFERRAL_CODE_INPUT_MAX = 64;
const AFFILIATE_NAME_MAX = 120;
const MAX_COMMISSION_PCT = 50;

export const captureReferralSchema = z.object({
  code: z.string().min(1).max(REFERRAL_CODE_INPUT_MAX),
});

export const createAffiliateSchema = z.object({
  name: z.string().trim().min(2).max(AFFILIATE_NAME_MAX),
  email: z.string().trim().email().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/, 'Código: 3-32 caracteres A-Z, 0-9, guion o guion bajo'),
  commissionPct: z.number().min(0).max(MAX_COMMISSION_PCT).default(10),
  isBusiness: z.literal(true, {
    errorMap: () => ({ message: 'Solo afiliados autónomos o agencias que emitan factura' }),
  }),
  userId: z.string().uuid().optional(),
  stripePromotionCodeId: z.string().trim().min(1).max(REFERRAL_CODE_INPUT_MAX).optional(),
});

export const affiliateReportQuerySchema = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
});

export type CreateAffiliateInput = z.infer<typeof createAffiliateSchema>;
