import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import type Stripe from 'stripe';

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  stripe: vi.fn(),
  sync: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/next', () => ({ getServerSession: () => mocks.session() }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('@/lib/stripe', () => ({ getStripeClient: () => mocks.stripe() }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/app/api/webhooks/stripe/subscription-sync', () => ({
  syncSubscription: (...args: unknown[]) => mocks.sync(...args),
  idOf: (ref: string | { id: string } | null | undefined) => (ref ? (typeof ref === 'string' ? ref : ref.id) : null),
}));

import { POST } from '../route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '660e8400-e29b-41d4-a716-446655440001';
const SESSION_ID = 'cs_test_a1B2c3';
const PERIOD_END = 1_762_592_000;

const authed = { user: { id: USER_ID }, expires: new Date(Date.now() + 86_400_000).toISOString() };

function checkoutSession(overrides: Record<string, unknown> = {}): Stripe.Checkout.Session {
  return {
    id: SESSION_ID,
    mode: 'subscription',
    status: 'complete',
    created: 1_760_000_000,
    client_reference_id: USER_ID,
    metadata: { user_id: USER_ID },
    subscription: { id: 'sub_1', items: { data: [{ current_period_end: PERIOD_END }] } },
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

function useStripeSession(value: Stripe.Checkout.Session | Error): ReturnType<typeof vi.fn> {
  const retrieve = value instanceof Error ? vi.fn().mockRejectedValue(value) : vi.fn().mockResolvedValue(value);
  mocks.stripe.mockReturnValue({ checkout: { sessions: { retrieve } } });
  return retrieve;
}

function request(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/billing/confirm', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue(authed);
  mocks.sync.mockResolvedValue({ outcome: 'written', userId: USER_ID, status: 'active', planCode: 'pro' });
});

describe('POST /api/billing/confirm', () => {
  it('returns 401 without a session', async () => {
    mocks.session.mockResolvedValue(null);
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(401);
    expect(mocks.stripe).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing id', {}],
    ['a non-checkout id', { sessionId: 'sub_123' }],
    ['malformed JSON', '{not json'],
  ])('returns 400 for %s', async (_label, body) => {
    const res = await POST(request(body));
    expect(res.status).toBe(400);
    expect((await res.json()).details).toBeDefined();
  });

  it('returns 503 when Stripe is not configured', async () => {
    mocks.stripe.mockReturnValue(null);
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(503);
  });

  it('returns 403 when the checkout belongs to another user (IDOR)', async () => {
    useStripeSession(checkoutSession({ client_reference_id: OTHER_ID, metadata: { user_id: OTHER_ID } }));
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(403);
    expect(mocks.sync).not.toHaveBeenCalled();
  });

  it('returns 404 when Stripe has no such session', async () => {
    useStripeSession(Object.assign(new Error('No such session'), { code: 'resource_missing' }));
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(404);
  });

  it('returns 410 for an expired session', async () => {
    useStripeSession(checkoutSession({ status: 'expired' }));
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(410);
  });

  it('returns pending while the payment is still processing', async () => {
    useStripeSession(checkoutSession());
    mocks.sync.mockResolvedValue({ outcome: 'written', userId: USER_ID, status: 'none', planCode: null });
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pending: true });
  });

  it('syncs a complete checkout now and returns the plan', async () => {
    const retrieve = useStripeSession(checkoutSession());
    const res = await POST(request({ sessionId: SESSION_ID }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      planCode: 'pro',
      status: 'active',
      currentPeriodEnd: new Date(PERIOD_END * 1000).toISOString(),
    });
    expect(retrieve).toHaveBeenCalledWith(SESSION_ID, { expand: ['subscription'] });
    expect(mocks.sync).toHaveBeenCalledWith(expect.objectContaining({ subscriptionId: 'sub_1', userIdHint: USER_ID }));
  });

  it('is idempotent: repeated confirmations return the same plan', async () => {
    useStripeSession(checkoutSession());
    mocks.sync
      .mockResolvedValueOnce({ outcome: 'written', userId: USER_ID, status: 'active', planCode: 'pro' })
      .mockResolvedValueOnce({ outcome: 'stale', userId: USER_ID, status: 'active', planCode: 'pro' });

    const first = await (await POST(request({ sessionId: SESSION_ID }))).json();
    const second = await (await POST(request({ sessionId: SESSION_ID }))).json();

    expect(second).toEqual(first);
    expect(mocks.sync).toHaveBeenCalledTimes(2);
  });

  it('returns 500 without internal details when Stripe or the DB fail', async () => {
    useStripeSession(new Error('stripe exploded with secret detail'));
    const res = await POST(request({ sessionId: SESSION_ID }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
    expect(mocks.logger.error).toHaveBeenCalled();
  });
});
