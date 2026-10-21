import { describe, it, expect } from 'vitest';
import { checkoutSchema } from '../billing';

describe('checkoutSchema', () => {
  it('accepts a valid plus/monthly payload', () => {
    const result = checkoutSchema.safeParse({ planCode: 'plus', interval: 'monthly' });
    expect(result.success).toBe(true);
  });

  it('accepts a valid pro/annual payload', () => {
    const result = checkoutSchema.safeParse({ planCode: 'pro', interval: 'annual' });
    expect(result.success).toBe(true);
  });

  it('rejects the free plan (nothing to check out)', () => {
    const result = checkoutSchema.safeParse({ planCode: 'free', interval: 'monthly' });
    expect(result.success).toBe(false);
  });

  it('rejects an unknown interval', () => {
    const result = checkoutSchema.safeParse({ planCode: 'plus', interval: 'weekly' });
    expect(result.success).toBe(false);
  });

  it('rejects a missing planCode', () => {
    const result = checkoutSchema.safeParse({ interval: 'monthly' });
    expect(result.success).toBe(false);
  });

  it('rejects a missing interval', () => {
    const result = checkoutSchema.safeParse({ planCode: 'plus' });
    expect(result.success).toBe(false);
  });

  it('accepts an optional boolean acknowledgeFounderOffer', () => {
    expect(checkoutSchema.safeParse({ planCode: 'pro', interval: 'annual', acknowledgeFounderOffer: true }).success).toBe(true);
    expect(checkoutSchema.safeParse({ planCode: 'pro', interval: 'annual', acknowledgeFounderOffer: false }).success).toBe(true);
  });

  it('rejects a non-boolean acknowledgeFounderOffer', () => {
    expect(checkoutSchema.safeParse({ planCode: 'pro', interval: 'annual', acknowledgeFounderOffer: 'true' }).success).toBe(false);
  });
});
