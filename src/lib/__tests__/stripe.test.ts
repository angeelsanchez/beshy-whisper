import { describe, it, expect, afterEach, vi } from 'vitest';

const ORIGINAL_KEY = process.env.STRIPE_SECRET_KEY;

afterEach(() => {
  if (ORIGINAL_KEY === undefined) {
    delete process.env.STRIPE_SECRET_KEY;
  } else {
    process.env.STRIPE_SECRET_KEY = ORIGINAL_KEY;
  }
});

describe('isStripeConfigured', () => {
  it('is false when STRIPE_SECRET_KEY is not set', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    vi.resetModules();
    const { isStripeConfigured } = await import('../stripe');
    expect(isStripeConfigured()).toBe(false);
  });

  it('is true when STRIPE_SECRET_KEY is set', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    vi.resetModules();
    const { isStripeConfigured } = await import('../stripe');
    expect(isStripeConfigured()).toBe(true);
  });
});

describe('getStripeClient', () => {
  it('returns null when STRIPE_SECRET_KEY is not set', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    vi.resetModules();
    const { getStripeClient } = await import('../stripe');
    expect(getStripeClient()).toBeNull();
  });

  it('returns the same cached instance across calls once configured', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    vi.resetModules();
    const { getStripeClient } = await import('../stripe');
    const first = getStripeClient();
    const second = getStripeClient();
    expect(first).not.toBeNull();
    expect(first).toBe(second);
  });
});
