import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetServerSession = vi.fn();
const mockFrom = vi.fn();
const mockGetStripeClient = vi.fn();

vi.mock('next-auth/next', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({
  authOptions: {},
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: (...args: unknown[]) => mockFrom(...args) },
}));

vi.mock('@/lib/stripe', () => ({
  getStripeClient: () => mockGetStripeClient(),
}));

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/product-events', () => ({ track: vi.fn().mockResolvedValue(undefined) }));

const mockGetAffiliateCheckoutInfo = vi.fn();
vi.mock('@/lib/referrals', () => ({
  getAffiliateCheckoutInfo: (...args: unknown[]) => mockGetAffiliateCheckoutInfo(...args),
}));

const mockGetFounderOffer = vi.fn();
vi.mock('@/lib/founder-offer', () => ({
  getFounderOffer: (...args: unknown[]) => mockGetFounderOffer(...args),
}));

import { POST } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

const mockSession = {
  user: { id: USER_ID, email: 'user@test.com', alias: 'BSY001', bsy_id: 'BSY001', name: 'Test', role: 'user' },
  expires: new Date(Date.now() + 86400000).toISOString(),
};

function makeRequest(body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost/api/billing/checkout', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetAffiliateCheckoutInfo.mockResolvedValue(null);
  mockGetFounderOffer.mockResolvedValue(null);
});

describe('POST /api/billing/checkout', () => {
  it('refuses checkout from inside the Google Play app (TWA cookie)', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'user-1', email: 'a@b.c' } });
    const req = new NextRequest('http://localhost/api/billing/checkout', {
      method: 'POST',
      body: JSON.stringify({ planCode: 'plus', interval: 'monthly' }),
      headers: { 'Content-Type': 'application/json', cookie: 'bsy_twa=1' },
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it('returns 401 when there is no session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));
    expect(res.status).toBe(401);
  });

  it('returns 400 for an invalid payload', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    const res = await POST(makeRequest({ planCode: 'free', interval: 'monthly' }));
    expect(res.status).toBe(400);
  });

  it('returns 503 when Stripe is not configured', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockGetStripeClient.mockReturnValue(null);
    const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));
    expect(res.status).toBe(503);
  });

  it('returns 503 when the plan has no Stripe price configured yet', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create: vi.fn() } } });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { stripe_price_id_monthly: null }, error: null }),
    });

    const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));
    expect(res.status).toBe(503);
  });

  it('creates a checkout session and returns its url when everything is configured', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    const mockCreate = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/session123' });
    mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create: mockCreate } } });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { stripe_price_id_monthly: 'price_123' }, error: null }),
    });

    const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.url).toBe('https://checkout.stripe.com/session123');
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'subscription',
        client_reference_id: USER_ID,
        line_items: [{ price: 'price_123', quantity: 1 }],
        allow_promotion_codes: true,
        subscription_data: { metadata: { user_id: USER_ID, plan_code: 'plus', interval: 'monthly' } },
        success_url: expect.stringMatching(/\/suscripcion\/confirmada\?session_id=\{CHECKOUT_SESSION_ID\}$/),
        cancel_url: expect.stringMatching(/\/precios\?checkout=cancelled$/),
        locale: 'es',
        billing_address_collection: 'auto',
      })
    );
  });

  it('applies the affiliate promotion code and tags the subscription with ref_code', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockGetAffiliateCheckoutInfo.mockResolvedValue({ code: 'LUCIA10', promotionCodeId: 'promo_1' });
    const mockCreate = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/s' });
    mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create: mockCreate } } });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { stripe_price_id_annual: 'price_a' }, error: null }),
    });

    await POST(makeRequest({ planCode: 'pro', interval: 'annual' }));

    const params = mockCreate.mock.calls[0][0];
    expect(params.discounts).toEqual([{ promotion_code: 'promo_1' }]);
    expect(params.allow_promotion_codes).toBeUndefined();
    expect(params.subscription_data.metadata.ref_code).toBe('LUCIA10');
  });

  it('keeps promotion codes open for affiliates without a Stripe promotion code', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockGetAffiliateCheckoutInfo.mockResolvedValue({ code: 'LUCIA10', promotionCodeId: null });
    const mockCreate = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/s' });
    mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create: mockCreate } } });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { stripe_price_id_monthly: 'price_123' }, error: null }),
    });

    await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));
    expect(mockCreate.mock.calls[0][0].allow_promotion_codes).toBe(true);
    expect(mockCreate.mock.calls[0][0].metadata.ref_code).toBe('LUCIA10');
  });

  it('returns 500 when Stripe throws creating the session', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockGetStripeClient.mockReturnValue({
      checkout: { sessions: { create: vi.fn().mockRejectedValue(new Error('stripe down')) } },
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { stripe_price_id_monthly: 'price_123' }, error: null }),
    });

    const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));
    expect(res.status).toBe(500);
  });
  describe('existing paid subscription guard', () => {
    function mockTables(subscription: Record<string, unknown> | null) {
      mockFrom.mockImplementation((table: string) => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue(
          table === 'subscriptions'
            ? { data: subscription, error: null }
            : { data: { stripe_price_id_monthly: 'price_123' }, error: null }
        ),
      }));
    }

    it('returns 409 instead of opening a second checkout for a live subscription', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const create = vi.fn();
      mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create } } });
      mockTables({ stripe_subscription_id: 'sub_1', status: 'active' });

      const res = await POST(makeRequest({ planCode: 'pro', interval: 'monthly' }));

      expect(res.status).toBe(409);
      expect(create).not.toHaveBeenCalled();
    });

    it('allows a new checkout once the previous subscription is canceled', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const create = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/x' });
      mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create } } });
      mockTables({ stripe_subscription_id: 'sub_1', status: 'canceled' });

      const res = await POST(makeRequest({ planCode: 'pro', interval: 'monthly' }));

      expect(res.status).toBe(200);
      expect(create).toHaveBeenCalled();
    });
  });

  describe('founder offer backstop', () => {
    function mockConfiguredCheckout() {
      const create = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/f' });
      mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create } } });
      mockFrom.mockImplementation((table: string) => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue(
          table === 'subscriptions'
            ? { data: null, error: null }
            : { data: { stripe_price_id_monthly: 'price_123' }, error: null }
        ),
      }));
      return create;
    }

    it('returns 409 with the remaining slots and starts no charge while the user can still be a founder', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const create = mockConfiguredCheckout();
      mockGetFounderOffer.mockResolvedValue({ remaining: 19 });

      const res = await POST(makeRequest({ planCode: 'pro', interval: 'monthly' }));

      expect(res.status).toBe(409);
      expect(await res.json()).toEqual(
        expect.objectContaining({ founderOfferAvailable: true, remaining: 19 })
      );
      expect(mockGetFounderOffer).toHaveBeenCalledWith(USER_ID);
      expect(create).not.toHaveBeenCalled();
    });

    it('treats acknowledgeFounderOffer=false like a missing flag', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const create = mockConfiguredCheckout();
      mockGetFounderOffer.mockResolvedValue({ remaining: 3 });

      const res = await POST(makeRequest({ planCode: 'pro', interval: 'monthly', acknowledgeFounderOffer: false }));

      expect(res.status).toBe(409);
      expect(create).not.toHaveBeenCalled();
    });

    it('opens the checkout when the user explicitly acknowledges the offer', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const create = mockConfiguredCheckout();
      mockGetFounderOffer.mockResolvedValue({ remaining: 19 });

      const res = await POST(makeRequest({ planCode: 'pro', interval: 'monthly', acknowledgeFounderOffer: true }));

      expect(res.status).toBe(200);
      expect(mockGetFounderOffer).not.toHaveBeenCalled();
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ locale: 'es' }));
      expect(create.mock.calls[0][0].metadata).toEqual({ user_id: USER_ID, plan_code: 'pro', interval: 'monthly' });
    });

    it('opens the checkout without asking when the offer does not apply', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const create = mockConfiguredCheckout();

      const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));

      expect(res.status).toBe(200);
      expect(create).toHaveBeenCalled();
    });

    it('rejects a non-boolean acknowledgeFounderOffer', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly', acknowledgeFounderOffer: 'yes' }));
      expect(res.status).toBe(400);
    });

    it('lets the live-subscription guard win over the founder offer', async () => {
      mockGetServerSession.mockResolvedValue(mockSession);
      mockGetStripeClient.mockReturnValue({ checkout: { sessions: { create: vi.fn() } } });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { stripe_subscription_id: 'sub_1', status: 'active' }, error: null }),
      });

      const res = await POST(makeRequest({ planCode: 'plus', interval: 'monthly' }));

      expect(res.status).toBe(409);
      expect((await res.json()).founderOfferAvailable).toBeUndefined();
      expect(mockGetFounderOffer).not.toHaveBeenCalled();
    });
  });
});
