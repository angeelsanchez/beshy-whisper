import { z } from 'zod';

export const checkoutSchema = z.object({
  planCode: z.enum(['plus', 'pro']),
  interval: z.enum(['monthly', 'semiannual', 'annual']),
  /** `true` = el usuario ha visto que aún puede ser miembro fundador gratis y quiere pagar igualmente. */
  acknowledgeFounderOffer: z.boolean().optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
