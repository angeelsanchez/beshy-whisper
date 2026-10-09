import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetStripeClient, mockLogger, state } = vi.hoisted(() => ({
  mockGetStripeClient: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  state: {
    eventsMaybeSingle: { data: null as unknown, error: null as unknown },
    eventsInsert: { error: null as unknown },
    subscriptionsUpsert: { error: null as unknown },
    subscriptionsUpdate: { error: null as unknown },
  },
}));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/stripe', () => ({ getStripeClient: () => mockGetStripeClient() }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn().mockResolvedValue(undefined) }));

const { mockMarkConverted, mockRecordCommission, mockClawback } = vi.hoisted(() => ({
  mockMarkConverted: vi.fn(),
  mockRecordCommission: vi.fn(),
  mockClawback: vi.fn(),
}));
vi.mock('@/lib/referrals', () => ({
  markReferralConverted: mockMarkConverted,
  recordAffiliateCommission: mockRecordCommission,
  applyCommissionClawback: mockClawback,
}));

const { mockResolvePlanCode } = vi.hoisted(() => ({ mockResolvePlanCode: vi.fn() }));
vi.mock('@/lib/billing-plans', () => ({ resolvePlanCode: mockResolvePlanCode }));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: vi.fn((table: 'stripe_events' | 'subscriptions') => {
      if (table === 'stripe_events') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockImplementation(() => Promise.resolve(state.eventsMaybeSingle)),
          insert: vi.fn().mockImplementation(() => Promise.resolve(state.eventsInsert)),
        };
      }
      return {
        upsert: vi.fn().mockImplementation(() => Promise.resolve(state.subscriptionsUpsert)),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockImplementation(() => Promise.resolve(state.subscriptionsUpdate)),
        }),
      };
    }),
  },
}));

import { POST } from '../route';

function makeRequest(body: string, signature = 'sig_123'): NextRequest {
  const headers: Record<string, string> = {};
  if (signature) headers['stripe-signature'] = signature;
  return new NextRequest('http://localhost/api/webhooks/stripe', { method: 'POST', body, headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.STRIPE_WEBHOOK_SECRET;
  state.eventsMaybeSingle = { data: null, error: null };
  state.eventsInsert = { error: null };
  state.subscriptionsUpsert = { error: null };
  state.subscriptionsUpdate = { error: null };
  mockResolvePlanCode.mockResolvedValue('pro');
});

describe('POST /api/webhooks/stripe', () => {
  it('returns 503 when Stripe is not configured', async () => {
    mockGetStripeClient.mockReturnValue(null);
    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(503);
  });

  it('returns 503 when the webhook secret is missing even if Stripe is configured', async () => {
    mockGetStripeClient.mockReturnValue({ webhooks: { constructEvent: vi.fn() } });
    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(503);
  });

  it('returns 401 when the stripe-signature header is missing', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({ webhooks: { constructEvent: vi.fn() } });
    const res = await POST(makeRequest('{}', ''));
    expect(res.status).toBe(401);
  });

  it('returns 401 when the signature is invalid', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => {
          throw new Error('bad signature');
        }),
      },
    });
    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(401);
  });

  it('dedupes an already-processed event', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    state.eventsMaybeSingle = { data: { id: 'evt_1' }, error: null };
    mockGetStripeClient.mockReturnValue({
      webhooks: { constructEvent: vi.fn(() => ({ id: 'evt_1', type: 'customer.subscription.updated', data: { object: {} } })) },
    });

    const res = await POST(makeRequest('{}'));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.deduped).toBe(true);
  });

  it('handles checkout.session.completed by retrieving and upserting the subscription', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    const subscription = {
      id: 'sub_1',
      customer: 'cus_1',
      status: 'trialing',
      trial_end: 1893456000,
      cancel_at_period_end: false,
      metadata: { plan_code: 'pro' },
      items: { data: [{ current_period_end: 1893456000 }] },
    };
    const mockRetrieve = vi.fn().mockResolvedValue(subscription);
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_2',
          type: 'checkout.session.completed',
          data: { object: { client_reference_id: 'user-1', subscription: 'sub_1' } },
        })),
      },
      subscriptions: { retrieve: mockRetrieve },
    });

    const res = await POST(makeRequest('{}'));

    expect(mockRetrieve).toHaveBeenCalledWith('sub_1');
    expect(mockMarkConverted).toHaveBeenCalledWith('user-1', 'sub_1');
    expect(res.status).toBe(200);
  });

  it('does not grant a plan or convert the referral when the plan cannot be resolved', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockResolvePlanCode.mockResolvedValue(null);
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_2b',
          type: 'checkout.session.completed',
          data: { object: { client_reference_id: 'user-1', subscription: 'sub_1' } },
        })),
      },
      subscriptions: {
        retrieve: vi.fn().mockResolvedValue({ id: 'sub_1', customer: 'cus_1', metadata: {}, items: { data: [] } }),
      },
    });

    const res = await POST(makeRequest('{}'));

    expect(res.status).toBe(200);
    expect(mockMarkConverted).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Could not resolve plan for Stripe subscription; not granting a paid plan',
      expect.objectContaining({ userId: 'user-1', subscriptionId: 'sub_1' })
    );
  });

  it('does nothing for checkout.session.completed without a client_reference_id', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    const mockRetrieve = vi.fn();
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_3',
          type: 'checkout.session.completed',
          data: { object: { client_reference_id: null, subscription: 'sub_1' } },
        })),
      },
      subscriptions: { retrieve: mockRetrieve },
    });

    const res = await POST(makeRequest('{}'));

    expect(mockRetrieve).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
  });

  it('handles customer.subscription.updated using metadata.user_id', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_4',
          type: 'customer.subscription.updated',
          data: {
            object: {
              id: 'sub_1',
              customer: 'cus_1',
              status: 'active',
              trial_end: null,
              cancel_at_period_end: false,
              metadata: { user_id: 'user-1', plan_code: 'plus' },
              items: { data: [{ current_period_end: 1893456000 }] },
            },
          },
        })),
      },
    });

    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(200);
  });

  it('logs and skips when subscription.updated is missing user_id metadata', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_5',
          type: 'customer.subscription.updated',
          data: { object: { id: 'sub_1', metadata: {}, items: { data: [] } } },
        })),
      },
    });

    const res = await POST(makeRequest('{}'));

    expect(res.status).toBe(200);
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Stripe subscription event missing user_id metadata',
      expect.objectContaining({ subscriptionId: 'sub_1' })
    );
  });

  it('handles customer.subscription.deleted by marking the row canceled', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_6',
          type: 'customer.subscription.deleted',
          data: { object: { id: 'sub_1' } },
        })),
      },
    });

    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(200);
  });

  it('handles invoice.payment_failed by marking the row past_due', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_7',
          type: 'invoice.payment_failed',
          data: { object: { parent: { subscription_details: { subscription: 'sub_1' } } } },
        })),
      },
    });

    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(200);
  });

  it('ignores invoice.payment_failed with no linked subscription', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_8',
          type: 'invoice.payment_failed',
          data: { object: { parent: null } },
        })),
      },
    });

    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(200);
  });

  it('acknowledges but logs unhandled event types', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({ id: 'evt_9', type: 'customer.created', data: { object: {} } })),
      },
    });

    const res = await POST(makeRequest('{}'));

    expect(res.status).toBe(200);
    expect(mockLogger.info).toHaveBeenCalledWith('Unhandled Stripe webhook event', { type: 'customer.created' });
  });

  it('returns 500 when a handler throws', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => ({
          id: 'evt_10',
          type: 'checkout.session.completed',
          data: { object: { client_reference_id: 'user-1', subscription: 'sub_1' } },
        })),
      },
      subscriptions: { retrieve: vi.fn().mockRejectedValue(new Error('stripe down')) },
    });

    const res = await POST(makeRequest('{}'));
    expect(res.status).toBe(500);
  });
  describe('affiliate commissions', () => {
    function stripeWith(event: unknown, extra: Record<string, unknown> = {}) {
      process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
      mockGetStripeClient.mockReturnValue({ webhooks: { constructEvent: vi.fn(() => event) }, ...extra });
    }

    const paidInvoice = {
      id: 'in_1',
      amount_paid: 4999,
      total: 4999,
      total_excluding_tax: 4131,
      currency: 'eur',
      created: 1790000000,
      status_transitions: { paid_at: 1790000100 },
      parent: { subscription_details: { subscription: 'sub_1' } },
    };

    it('records a commission on invoice.paid using the amount excluding VAT', async () => {
      stripeWith({ id: 'evt_p1', type: 'invoice.paid', data: { object: paidInvoice } });
      const res = await POST(makeRequest('{}'));
      expect(res.status).toBe(200);
      expect(mockRecordCommission).toHaveBeenCalledWith({
        invoiceId: 'in_1',
        subscriptionId: 'sub_1',
        netAmountCents: 4131,
        currency: 'eur',
        paidAt: new Date(1790000100 * 1000),
      });
    });

    it('falls back to total and creation date when fields are missing', async () => {
      const invoice = { ...paidInvoice, total_excluding_tax: null, status_transitions: null, parent: { subscription_details: { subscription: { id: 'sub_2' } } } };
      stripeWith({ id: 'evt_p2', type: 'invoice.paid', data: { object: invoice } });
      await POST(makeRequest('{}'));
      expect(mockRecordCommission).toHaveBeenCalledWith(expect.objectContaining({
        subscriptionId: 'sub_2', netAmountCents: 4999, paidAt: new Date(1790000000 * 1000),
      }));
    });

    it('ignores zero-amount (trial) invoices and invoices without subscription', async () => {
      stripeWith({ id: 'evt_p3', type: 'invoice.paid', data: { object: { ...paidInvoice, amount_paid: 0 } } });
      await POST(makeRequest('{}'));
      stripeWith({ id: 'evt_p4', type: 'invoice.paid', data: { object: { ...paidInvoice, parent: null } } });
      await POST(makeRequest('{}'));
      expect(mockRecordCommission).not.toHaveBeenCalled();
    });

    it('claws back commission on charge.refunded via the invoice payment', async () => {
      const list = vi.fn().mockResolvedValue({ data: [{ invoice: 'in_1' }] });
      stripeWith(
        { id: 'evt_r1', type: 'charge.refunded', data: { object: { payment_intent: 'pi_1', amount: 4999, amount_refunded: 4999 } } },
        { invoicePayments: { list } }
      );
      await POST(makeRequest('{}'));
      expect(list).toHaveBeenCalledWith({ payment: { type: 'payment_intent', payment_intent: 'pi_1' }, limit: 1 });
      expect(mockClawback).toHaveBeenCalledWith({ invoiceId: 'in_1', refundedCents: 4999, chargedCents: 4999 });
    });

    it('handles expanded refs and skips refunds without invoice or payment intent', async () => {
      const list = vi.fn().mockResolvedValue({ data: [{ invoice: { id: 'in_9' } }] });
      stripeWith(
        { id: 'evt_r2', type: 'charge.refunded', data: { object: { payment_intent: { id: 'pi_9' }, amount: 100, amount_refunded: 50 } } },
        { invoicePayments: { list } }
      );
      await POST(makeRequest('{}'));
      expect(mockClawback).toHaveBeenCalledWith({ invoiceId: 'in_9', refundedCents: 50, chargedCents: 100 });

      mockClawback.mockClear();
      stripeWith(
        { id: 'evt_r3', type: 'charge.refunded', data: { object: { payment_intent: 'pi_2', amount: 100, amount_refunded: 50 } } },
        { invoicePayments: { list: vi.fn().mockResolvedValue({ data: [] }) } }
      );
      await POST(makeRequest('{}'));
      stripeWith({ id: 'evt_r4', type: 'charge.refunded', data: { object: { payment_intent: null, amount: 100, amount_refunded: 50 } } });
      await POST(makeRequest('{}'));
      expect(mockClawback).not.toHaveBeenCalled();
    });
  });
});
