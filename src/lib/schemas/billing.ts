import { z } from 'zod';

export const checkoutSchema = z.object({
  planCode: z.enum(['plus', 'pro']),
  interval: z.enum(['monthly', 'semiannual', 'annual']),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
