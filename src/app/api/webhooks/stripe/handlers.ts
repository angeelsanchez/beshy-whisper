import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { applyCommissionClawback, markReferralConverted, recordAffiliateCommission } from '@/lib/referrals';
import { statusGrantsAccess } from '@/lib/billing-plans';
import { idOf, syncSubscription, validUserId } from '@/app/api/webhooks/stripe/subscription-sync';

const MS_PER_SECOND = 1000;
const UNIQUE_VIOLATION = '23505';

export type ClaimResult = 'claimed' | 'duplicate';

/**
 * Atomic idempotency: the PK on `stripe_events.id` lets exactly one delivery of
 * an event claim it. Any other DB error throws so Stripe retries.
 */
export async function claimEvent(event: Stripe.Event): Promise<ClaimResult> {
  const { error } = await supabaseAdmin.from('stripe_events').insert({ id: event.id, type: event.type });
  if (!error) return 'claimed';
  if (error.code === UNIQUE_VIOLATION) return 'duplicate';
  logger.error('Error claiming Stripe event', { eventId: event.id, detail: error.message });
  throw new Error('Error claiming Stripe event');
}

/** Frees a claimed event whose processing failed, so Stripe's retry can run it. */
export async function releaseEvent(eventId: string): Promise<void> {
  const { error } = await supabaseAdmin.from('stripe_events').delete().eq('id', eventId);
  if (error) {
    logger.error('Error releasing failed Stripe event; its retries will be deduped', { eventId, detail: error.message });
  }
}

async function handleCheckoutCompleted(event: Stripe.Event, session: Stripe.Checkout.Session, stripe: Stripe): Promise<void> {
  const userId = validUserId(session.client_reference_id);
  const subscriptionId = idOf(session.subscription);
  if (!userId || !subscriptionId) return;

  const result = await syncSubscription({ stripe, subscriptionId, eventCreated: event.created, userIdHint: userId });
  if (!result.status || !statusGrantsAccess(result.status)) return;

  await markReferralConverted(userId, subscriptionId);
  await track(userId, 'subscribed', { planCode: result.planCode, interval: session.metadata?.interval ?? null });
}

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription);
}

async function syncFromInvoice(event: Stripe.Event, invoice: Stripe.Invoice, stripe: Stripe): Promise<string | null> {
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return null;
  const result = await syncSubscription({
    stripe,
    subscriptionId,
    eventCreated: event.created,
    userIdHint: invoice.parent?.subscription_details?.metadata?.user_id,
  });
  return result.userId;
}

async function handleInvoicePaid(event: Stripe.Event, invoice: Stripe.Invoice, stripe: Stripe): Promise<void> {
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return;

  const userId = await syncFromInvoice(event, invoice, stripe);
  if (!invoice.id || invoice.amount_paid <= 0) return;

  const paidAtSeconds = invoice.status_transitions?.paid_at ?? invoice.created;
  await recordAffiliateCommission({
    invoiceId: invoice.id,
    subscriptionId,
    netAmountCents: invoice.total_excluding_tax ?? invoice.total,
    currency: invoice.currency,
    paidAt: new Date(paidAtSeconds * MS_PER_SECOND),
    referredUserId: userId,
  });
}

async function handleChargeRefunded(charge: Stripe.Charge, stripe: Stripe): Promise<void> {
  const paymentIntent = idOf(charge.payment_intent);
  if (!paymentIntent) return;

  const payments = await stripe.invoicePayments.list({
    payment: { type: 'payment_intent', payment_intent: paymentIntent },
    limit: 1,
  });
  const invoiceId = idOf(payments.data[0]?.invoice);
  if (!invoiceId) return;

  await applyCommissionClawback({ invoiceId, refundedCents: charge.amount_refunded, chargedCents: charge.amount });
}

async function handleSubscriptionEvent(event: Stripe.Event, subscription: Stripe.Subscription, stripe: Stripe): Promise<void> {
  await syncSubscription({
    stripe,
    subscriptionId: subscription.id,
    eventCreated: event.created,
    payload: subscription,
    final: event.type === 'customer.subscription.deleted',
  });
}

/** Throws on any failure that a Stripe retry could fix. */
export async function handleStripeEvent(event: Stripe.Event, stripe: Stripe): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed':
      return handleCheckoutCompleted(event, event.data.object, stripe);
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      return handleSubscriptionEvent(event, event.data.object, stripe);
    case 'invoice.payment_failed':
      await syncFromInvoice(event, event.data.object, stripe);
      return;
    case 'invoice.paid':
      return handleInvoicePaid(event, event.data.object, stripe);
    case 'charge.refunded':
      return handleChargeRefunded(event.data.object, stripe);
    default:
      logger.info('Unhandled Stripe webhook event', { type: event.type });
  }
}
