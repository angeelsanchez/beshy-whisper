import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { db, mockGetStripeClient, mockLogger, mockTrack } = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  mockGetStripeClient: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  mockTrack: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/stripe', () => ({ getStripeClient: () => mockGetStripeClient() }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: (table: string) => db.current.from(table) },
}));

const { mockMarkConverted, mockRecordCommission, mockClawback, mockResolvePlanCode } = vi.hoisted(() => ({
  mockMarkConverted: vi.fn(),
  mockRecordCommission: vi.fn(),
  mockClawback: vi.fn(),
  mockResolvePlanCode: vi.fn(),
}));
vi.mock('@/lib/referrals', () => ({
  markReferralConverted: mockMarkConverted,
  recordAffiliateCommission: mockRecordCommission,
  applyCommissionClawback: mockClawback,
}));
vi.mock('@/lib/billing-plans', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/billing-plans')>()),
  resolvePlanCode: mockResolvePlanCode,
}));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import { POST } from '../route';

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER_USER = '22222222-2222-4222-8222-222222222222';
const PERIOD_END = 1893456000;

interface SubscriptionFixture {
  readonly id?: string;
  readonly status?: string;
  readonly metadata?: Record<string, string>;
  readonly trial_end?: number | null;
  readonly cancel_at_period_end?: boolean;
}

function stripeSubscription(overrides: SubscriptionFixture = {}) {
  return {
    id: 'sub_1',
    customer: 'cus_1',
    status: 'active',
    trial_end: null,
    cancel_at_period_end: false,
    metadata: { user_id: USER },
    items: { data: [{ current_period_end: PERIOD_END, price: { id: 'price_pro_m', metadata: { plan_code: 'pro' } } }] },
    ...overrides,
  };
}

function stripeEvent(type: string, object: unknown, created = 1000, id = 'evt_1') {
  return { id, type, created, data: { object } };
}

interface StripeStub {
  readonly retrieve: ReturnType<typeof vi.fn>;
  readonly list: ReturnType<typeof vi.fn>;
}

function setupStripe(event: unknown, live: unknown = stripeSubscription()): StripeStub {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
  const retrieve = live instanceof Error ? vi.fn().mockRejectedValue(live) : vi.fn().mockResolvedValue(live);
  const list = vi.fn().mockResolvedValue({ data: [] });
  mockGetStripeClient.mockReturnValue({
    webhooks: { constructEvent: vi.fn(() => event) },
    subscriptions: { retrieve },
    invoicePayments: { list },
  });
  return { retrieve, list };
}

function resourceMissing(): Error {
  return Object.assign(new Error('No such subscription'), { code: 'resource_missing' });
}

function makeRequest(signature = 'sig_123'): NextRequest {
  const headers: Record<string, string> = {};
  if (signature) headers['stripe-signature'] = signature;
  return new NextRequest('http://localhost/api/webhooks/stripe', { method: 'POST', body: '{}', headers });
}

function callsTo(table: string, method: string) {
  return db.current.calls.filter((c) => c.table === table && c.method === method);
}

function upserted(): Record<string, unknown> | undefined {
  return callsTo('subscriptions', 'upsert')[0]?.args[0] as Record<string, unknown> | undefined;
}

function storedRow(row: Record<string, unknown> | null): void {
  db.current.queue('subscriptions', { data: row }, { error: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.STRIPE_WEBHOOK_SECRET;
  db.current = createSupabaseChainMock();
  mockResolvePlanCode.mockResolvedValue('pro');
  mockRecordCommission.mockResolvedValue('recorded');
  mockMarkConverted.mockResolvedValue(undefined);
});

describe('POST /api/webhooks/stripe — configuration and signature', () => {
  it('returns 503 when Stripe is not configured', async () => {
    mockGetStripeClient.mockReturnValue(null);
    expect((await POST(makeRequest())).status).toBe(503);
  });

  it('returns 503 when the webhook secret is missing even if Stripe is configured', async () => {
    mockGetStripeClient.mockReturnValue({ webhooks: { constructEvent: vi.fn() } });
    expect((await POST(makeRequest())).status).toBe(503);
  });

  it('returns 400 when the stripe-signature header is missing', async () => {
    setupStripe({});
    expect((await POST(makeRequest(''))).status).toBe(400);
  });

  it('returns 400 when the signature is invalid, without touching the DB', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    mockGetStripeClient.mockReturnValue({
      webhooks: {
        constructEvent: vi.fn(() => {
          throw new Error('bad signature');
        }),
      },
    });
    expect((await POST(makeRequest())).status).toBe(400);
    expect(db.current.calls).toHaveLength(0);
  });
});

describe('POST /api/webhooks/stripe — idempotency', () => {
  it('claims the event before processing it', async () => {
    setupStripe(stripeEvent('customer.created', {}));
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(callsTo('stripe_events', 'insert')[0]?.args[0]).toEqual({ id: 'evt_1', type: 'customer.created' });
    expect(mockLogger.info).toHaveBeenCalledWith('Unhandled Stripe webhook event', { type: 'customer.created' });
  });

  it('skips a duplicate event when the claim hits the unique constraint', async () => {
    const { retrieve } = setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription()));
    db.current.queue('stripe_events', { error: { code: '23505', message: 'duplicate key' } });

    const res = await POST(makeRequest());

    expect(res.status).toBe(200);
    expect((await res.json()).deduped).toBe(true);
    expect(retrieve).not.toHaveBeenCalled();
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
  });

  it('returns 500 without processing when the claim fails for another reason', async () => {
    const { retrieve } = setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription()));
    db.current.queue('stripe_events', { error: { code: '08006', message: 'connection lost' } });

    expect((await POST(makeRequest())).status).toBe(500);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('releases the claim when processing fails so the retry can run', async () => {
    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription()));
    db.current.queue('subscriptions', { data: null }, { error: { message: 'db down' } });

    const res = await POST(makeRequest());

    expect(res.status).toBe(500);
    expect(callsTo('stripe_events', 'delete')).toHaveLength(1);
    expect(callsTo('stripe_events', 'eq')[0]?.args).toEqual(['id', 'evt_1']);
    expect(mockLogger.error).toHaveBeenCalledWith('Error upserting subscription from Stripe webhook', { detail: 'db down' });
  });

  it('logs when the claim cannot be released', async () => {
    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription()), new Error('stripe down'));
    db.current.queue('stripe_events', { error: null }, { error: { message: 'db down' } });

    expect((await POST(makeRequest())).status).toBe(500);
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Error releasing failed Stripe event; its retries will be deduped',
      expect.objectContaining({ eventId: 'evt_1' })
    );
  });
});

describe('POST /api/webhooks/stripe — checkout.session.completed', () => {
  const session = { client_reference_id: USER, subscription: 'sub_1', metadata: { interval: 'monthly' } };

  it('syncs the live subscription, converts the referral and tracks the purchase', async () => {
    const { retrieve } = setupStripe(
      stripeEvent('checkout.session.completed', session, 1234),
      stripeSubscription({ status: 'trialing', trial_end: PERIOD_END })
    );
    storedRow(null);

    expect((await POST(makeRequest())).status).toBe(200);
    expect(retrieve).toHaveBeenCalledWith('sub_1');
    expect(upserted()).toEqual(
      expect.objectContaining({
        user_id: USER,
        plan_code: 'pro',
        status: 'trialing',
        stripe_customer_id: 'cus_1',
        stripe_subscription_id: 'sub_1',
        trial_end: new Date(PERIOD_END * 1000).toISOString(),
        current_period_end: new Date(PERIOD_END * 1000).toISOString(),
        cancel_at_period_end: false,
        last_event_created: 1234,
      })
    );
    expect(mockMarkConverted).toHaveBeenCalledWith(USER, 'sub_1');
    expect(mockTrack).toHaveBeenCalledWith(USER, 'subscribed', { planCode: 'pro', interval: 'monthly' });
  });

  it('never grants a plan when the price cannot be mapped, and asks Stripe to retry', async () => {
    mockResolvePlanCode.mockResolvedValue(null);
    setupStripe(stripeEvent('checkout.session.completed', session));

    expect((await POST(makeRequest())).status).toBe(500);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
    expect(mockMarkConverted).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Could not resolve plan for Stripe subscription; not granting a paid plan',
      expect.objectContaining({ userId: USER, subscriptionId: 'sub_1' })
    );
  });

  it('does not convert the referral when the subscription grants no access', async () => {
    setupStripe(stripeEvent('checkout.session.completed', session), stripeSubscription({ status: 'incomplete' }));
    storedRow(null);

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
    expect(mockMarkConverted).not.toHaveBeenCalled();
  });

  it('ignores sessions without a valid user or subscription', async () => {
    const { retrieve } = setupStripe(stripeEvent('checkout.session.completed', { ...session, client_reference_id: 'not-a-uuid' }));
    expect((await POST(makeRequest())).status).toBe(200);
    setupStripe(stripeEvent('checkout.session.completed', { ...session, subscription: null }));
    expect((await POST(makeRequest())).status).toBe(200);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('returns 500 when Stripe is unreachable', async () => {
    setupStripe(stripeEvent('checkout.session.completed', session), new Error('stripe down'));
    expect((await POST(makeRequest())).status).toBe(500);
  });

  it('returns 500 when converting the referral fails', async () => {
    setupStripe(stripeEvent('checkout.session.completed', session));
    storedRow(null);
    mockMarkConverted.mockRejectedValue(new Error('Error marking referral converted'));
    expect((await POST(makeRequest())).status).toBe(500);
  });
});

describe('POST /api/webhooks/stripe — subscription events', () => {
  it('writes the live state instead of the event payload', async () => {
    const { retrieve } = setupStripe(
      stripeEvent('customer.subscription.updated', stripeSubscription({ status: 'active' })),
      stripeSubscription({ status: 'past_due', cancel_at_period_end: true })
    );
    storedRow({ stripe_subscription_id: 'sub_1', status: 'active', last_event_created: 900 });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(retrieve).toHaveBeenCalledWith('sub_1');
    expect(upserted()).toEqual(expect.objectContaining({ status: 'past_due', plan_code: 'pro', cancel_at_period_end: true }));
  });

  it.each([
    ['unpaid', 'canceled'],
    ['incomplete_expired', 'canceled'],
    ['paused', 'none'],
    ['canceled', 'canceled'],
  ])('removes the paid plan when Stripe reports %s', async (stripeStatus, stored) => {
    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription()), stripeSubscription({ status: stripeStatus }));
    storedRow({ stripe_subscription_id: 'sub_1', status: 'active', last_event_created: 900 });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(upserted()).toEqual(expect.objectContaining({ status: stored, plan_code: 'free' }));
    expect(mockResolvePlanCode).not.toHaveBeenCalled();
  });

  it('marks a deleted subscription canceled and ignores a stale update that arrives later', async () => {
    const { retrieve } = setupStripe(
      stripeEvent('customer.subscription.deleted', stripeSubscription({ status: 'canceled' }), 2000, 'evt_del')
    );
    storedRow({ stripe_subscription_id: 'sub_1', status: 'active', last_event_created: 1500 });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(retrieve).not.toHaveBeenCalled();
    expect(upserted()).toEqual(expect.objectContaining({ status: 'canceled', plan_code: 'free', last_event_created: 2000 }));

    db.current.reset();
    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription({ status: 'active' }), 1800, 'evt_old'));
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'canceled', last_event_created: 2000 } });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
    expect(mockLogger.info).toHaveBeenCalledWith('Skipping Stripe subscription snapshot', { subscriptionId: 'sub_1', reason: 'stale' });
  });

  it('never resurrects a canceled subscription from the payload when Stripe no longer has it', async () => {
    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription({ status: 'active' }), 2000), resourceMissing());
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'canceled', last_event_created: 2000 } });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
    expect(mockLogger.warn).toHaveBeenCalledWith('Stripe subscription not found; using event payload', { subscriptionId: 'sub_1' });
  });

  it('uses the payload when Stripe no longer has the subscription and nothing newer was applied', async () => {
    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription({ status: 'active' }), 2000), resourceMissing());
    storedRow({ stripe_subscription_id: 'sub_1', status: 'active', last_event_created: '1500' });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(upserted()).toEqual(expect.objectContaining({ status: 'active', last_event_created: 2000 }));
  });

  it('does not let an incomplete subscription overwrite an in-app trial', async () => {
    setupStripe(stripeEvent('customer.subscription.created', stripeSubscription()), stripeSubscription({ status: 'incomplete' }));
    db.current.queue('subscriptions', { data: { stripe_subscription_id: null, status: 'trialing', last_event_created: null } });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
  });

  it('does not let a late cancellation of an old subscription cancel the current one', async () => {
    setupStripe(stripeEvent('customer.subscription.deleted', stripeSubscription({ id: 'sub_old', status: 'canceled' })));
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_new', status: 'active', last_event_created: 900 } });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
  });

  it('resolves the user from the stored customer when metadata lacks user_id', async () => {
    const orphan = stripeSubscription({ metadata: {} });
    setupStripe(stripeEvent('customer.subscription.updated', orphan), orphan);
    db.current.queue('subscriptions', { data: null }, { data: { user_id: OTHER_USER } });
    storedRow({ stripe_subscription_id: 'sub_1', status: 'active', last_event_created: null });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'eq').slice(0, 2).map((c) => c.args)).toEqual([
      ['stripe_subscription_id', 'sub_1'],
      ['stripe_customer_id', 'cus_1'],
    ]);
    expect(upserted()).toEqual(expect.objectContaining({ user_id: OTHER_USER }));
  });

  it('logs and acknowledges when no user can be resolved', async () => {
    const orphan = { ...stripeSubscription({ metadata: {} }), customer: { id: 'cus_9' } };
    setupStripe(stripeEvent('customer.subscription.updated', orphan), orphan);

    expect((await POST(makeRequest())).status).toBe(200);
    expect(callsTo('subscriptions', 'upsert')).toHaveLength(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Stripe subscription event missing user_id metadata', { subscriptionId: 'sub_1' });
  });

  it('returns 500 when resolving or reading the stored row fails', async () => {
    const orphan = stripeSubscription({ metadata: {} });
    setupStripe(stripeEvent('customer.subscription.updated', orphan), orphan);
    db.current.queue('subscriptions', { error: { message: 'db' } });
    expect((await POST(makeRequest())).status).toBe(500);

    setupStripe(stripeEvent('customer.subscription.updated', stripeSubscription()));
    db.current.queue('subscriptions', { error: { message: 'db' } });
    expect((await POST(makeRequest())).status).toBe(500);
    expect(mockLogger.error).toHaveBeenCalledWith('Error reading stored subscription', { detail: 'db' });
  });
});

describe('POST /api/webhooks/stripe — invoices', () => {
  const paidInvoice = {
    id: 'in_1',
    amount_paid: 4999,
    total: 4999,
    total_excluding_tax: 4131,
    currency: 'eur',
    created: 1790000000,
    status_transitions: { paid_at: 1790000100 },
    parent: { subscription_details: { subscription: 'sub_1', metadata: { user_id: USER } } },
  };

  it('invoice.payment_failed syncs the live subscription instead of forcing past_due', async () => {
    const { retrieve } = setupStripe(stripeEvent('invoice.payment_failed', paidInvoice), stripeSubscription({ status: 'active' }));
    storedRow({ stripe_subscription_id: 'sub_1', status: 'active', last_event_created: 900 });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(retrieve).toHaveBeenCalledWith('sub_1');
    expect(upserted()).toEqual(expect.objectContaining({ status: 'active' }));
  });

  it('ignores invoices without a linked subscription', async () => {
    const { retrieve } = setupStripe(stripeEvent('invoice.payment_failed', { parent: null }));
    expect((await POST(makeRequest())).status).toBe(200);
    setupStripe(stripeEvent('invoice.paid', { ...paidInvoice, parent: null }));
    expect((await POST(makeRequest())).status).toBe(200);
    expect(retrieve).not.toHaveBeenCalled();
    expect(mockRecordCommission).not.toHaveBeenCalled();
  });

  it('records the commission even when invoice.paid arrives before checkout.session.completed', async () => {
    setupStripe(stripeEvent('invoice.paid', paidInvoice));
    storedRow(null);

    expect((await POST(makeRequest())).status).toBe(200);
    expect(upserted()).toEqual(expect.objectContaining({ user_id: USER, status: 'active', plan_code: 'pro' }));
    expect(mockRecordCommission).toHaveBeenCalledWith({
      invoiceId: 'in_1',
      subscriptionId: 'sub_1',
      netAmountCents: 4131,
      currency: 'eur',
      paidAt: new Date(1790000100 * 1000),
      referredUserId: USER,
    });
  });

  it('falls back to total and creation date when fields are missing', async () => {
    const invoice = {
      ...paidInvoice,
      total_excluding_tax: null,
      status_transitions: null,
      parent: { subscription_details: { subscription: { id: 'sub_2' }, metadata: null } },
    };
    setupStripe(stripeEvent('invoice.paid', invoice), resourceMissing());

    expect((await POST(makeRequest())).status).toBe(200);
    expect(mockRecordCommission).toHaveBeenCalledWith(
      expect.objectContaining({ subscriptionId: 'sub_2', netAmountCents: 4999, paidAt: new Date(1790000000 * 1000), referredUserId: null })
    );
  });

  it('ignores zero-amount (trial) invoices for commissions', async () => {
    setupStripe(stripeEvent('invoice.paid', { ...paidInvoice, amount_paid: 0 }), stripeSubscription({ status: 'trialing' }));
    storedRow(null);
    expect((await POST(makeRequest())).status).toBe(200);
    expect(mockRecordCommission).not.toHaveBeenCalled();
  });

  it('returns 500 and releases the event when the commission cannot be stored', async () => {
    setupStripe(stripeEvent('invoice.paid', paidInvoice));
    storedRow(null);
    mockRecordCommission.mockRejectedValue(new Error('Error recording affiliate commission'));

    expect((await POST(makeRequest())).status).toBe(500);
    expect(callsTo('stripe_events', 'delete')).toHaveLength(1);
  });
});

describe('POST /api/webhooks/stripe — refunds', () => {
  it('claws back commission on charge.refunded via the invoice payment', async () => {
    const { list } = setupStripe(stripeEvent('charge.refunded', { payment_intent: 'pi_1', amount: 4999, amount_refunded: 4999 }));
    list.mockResolvedValue({ data: [{ invoice: 'in_1' }] });

    expect((await POST(makeRequest())).status).toBe(200);
    expect(list).toHaveBeenCalledWith({ payment: { type: 'payment_intent', payment_intent: 'pi_1' }, limit: 1 });
    expect(mockClawback).toHaveBeenCalledWith({ invoiceId: 'in_1', refundedCents: 4999, chargedCents: 4999 });
  });

  it('handles expanded refs and skips refunds without invoice or payment intent', async () => {
    const { list } = setupStripe(stripeEvent('charge.refunded', { payment_intent: { id: 'pi_9' }, amount: 100, amount_refunded: 50 }));
    list.mockResolvedValue({ data: [{ invoice: { id: 'in_9' } }] });
    await POST(makeRequest());
    expect(mockClawback).toHaveBeenCalledWith({ invoiceId: 'in_9', refundedCents: 50, chargedCents: 100 });

    mockClawback.mockClear();
    setupStripe(stripeEvent('charge.refunded', { payment_intent: 'pi_2', amount: 100, amount_refunded: 50 }));
    await POST(makeRequest());
    setupStripe(stripeEvent('charge.refunded', { payment_intent: null, amount: 100, amount_refunded: 50 }));
    await POST(makeRequest());
    expect(mockClawback).not.toHaveBeenCalled();
  });

  it('returns 500 when the clawback cannot be stored', async () => {
    const { list } = setupStripe(stripeEvent('charge.refunded', { payment_intent: 'pi_1', amount: 100, amount_refunded: 100 }));
    list.mockResolvedValue({ data: [{ invoice: 'in_1' }] });
    mockClawback.mockRejectedValue(new Error('Error applying commission clawback'));
    expect((await POST(makeRequest())).status).toBe(500);
  });
});
