import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripeClient } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { applyCommissionClawback, markReferralConverted, recordAffiliateCommission } from '@/lib/referrals';
import { resolvePlanCode, type PaidPlanCode } from '@/lib/billing-plans';

const SUBSCRIPTION_STATUS_MAP: Record<Stripe.Subscription.Status, string> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  canceled: 'canceled',
  unpaid: 'past_due',
  incomplete: 'none',
  incomplete_expired: 'canceled',
  paused: 'canceled',
};

async function upsertSubscriptionFromStripe(
  userId: string,
  subscription: Stripe.Subscription
): Promise<PaidPlanCode | null> {
  const planCode = await resolvePlanCode(subscription);
  if (!planCode) {
    logger.error('Could not resolve plan for Stripe subscription; not granting a paid plan', {
      userId,
      subscriptionId: subscription.id,
    });
    return null;
  }

  const item = subscription.items.data[0];
  const currentPeriodEnd = item ? new Date(item.current_period_end * 1000).toISOString() : null;

  const { error } = await supabaseAdmin.from('subscriptions').upsert(
    {
      user_id: userId,
      plan_code: planCode,
      stripe_customer_id: typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id,
      stripe_subscription_id: subscription.id,
      status: SUBSCRIPTION_STATUS_MAP[subscription.status] ?? 'none',
      trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
      current_period_end: currentPeriodEnd,
      cancel_at_period_end: subscription.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    logger.error('Error upserting subscription from Stripe webhook', { userId, detail: error.message });
  }
  return planCode;
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session, stripe: Stripe): Promise<void> {
  const userId = session.client_reference_id;
  if (!userId || typeof session.subscription !== 'string') return;

  const subscription = await stripe.subscriptions.retrieve(session.subscription);
  const planCode = await upsertSubscriptionFromStripe(userId, subscription);
  if (!planCode) return;
  await markReferralConverted(userId, subscription.id);
  await track(userId, 'subscribed', {
    planCode,
    interval: session.metadata?.interval ?? null,
  });
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
  const userId = subscription.metadata?.user_id;
  if (!userId) {
    logger.error('Stripe subscription event missing user_id metadata', { subscriptionId: subscription.id });
    return;
  }
  await upsertSubscriptionFromStripe(userId, subscription);
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'canceled', updated_at: new Date().toISOString() })
    .eq('stripe_subscription_id', subscription.id);

  if (error) {
    logger.error('Error marking subscription canceled', { subscriptionId: subscription.id, detail: error.message });
  }
}

const MS_PER_SECOND = 1000;

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const subscriptionRef = invoice.parent?.subscription_details?.subscription;
  return (typeof subscriptionRef === 'string' ? subscriptionRef : subscriptionRef?.id) ?? null;
}

async function handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId || !invoice.id || invoice.amount_paid <= 0) return;

  const paidAtSeconds = invoice.status_transitions?.paid_at ?? invoice.created;
  await recordAffiliateCommission({
    invoiceId: invoice.id,
    subscriptionId,
    netAmountCents: invoice.total_excluding_tax ?? invoice.total,
    currency: invoice.currency,
    paidAt: new Date(paidAtSeconds * MS_PER_SECOND),
  });
}

async function handleChargeRefunded(charge: Stripe.Charge, stripe: Stripe): Promise<void> {
  const paymentIntent = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
  if (!paymentIntent) return;

  const payments = await stripe.invoicePayments.list({
    payment: { type: 'payment_intent', payment_intent: paymentIntent },
    limit: 1,
  });
  const invoiceRef = payments.data[0]?.invoice;
  const invoiceId = typeof invoiceRef === 'string' ? invoiceRef : invoiceRef?.id;
  if (!invoiceId) return;

  await applyCommissionClawback({ invoiceId, refundedCents: charge.amount_refunded, chargedCents: charge.amount });
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return;

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'past_due', updated_at: new Date().toISOString() })
    .eq('stripe_subscription_id', subscriptionId);

  if (error) {
    logger.error('Error marking subscription past_due', { detail: error.message });
  }
}

async function alreadyProcessed(eventId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from('stripe_events').select('id').eq('id', eventId).maybeSingle();
  return Boolean(data);
}

async function markProcessed(eventId: string, type: string): Promise<void> {
  const { error } = await supabaseAdmin.from('stripe_events').insert({ id: eventId, type });
  if (error) {
    logger.error('Error recording processed Stripe event', { eventId, detail: error.message });
  }
}

export async function POST(request: NextRequest) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripe || !webhookSecret) {
    return NextResponse.json({ error: 'Billing no configurado todavía' }, { status: 503 });
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Falta la firma de Stripe' }, { status: 401 });
  }

  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    logger.error('Invalid Stripe webhook signature', { detail: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: 'Firma inválida' }, { status: 401 });
  }

  if (await alreadyProcessed(event.id)) {
    return NextResponse.json({ received: true, deduped: true });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session, stripe);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice);
        break;
      case 'invoice.paid':
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        break;
      case 'charge.refunded':
        await handleChargeRefunded(event.data.object as Stripe.Charge, stripe);
        break;
      default:
        logger.info('Unhandled Stripe webhook event', { type: event.type });
    }
  } catch (err) {
    logger.error('Error handling Stripe webhook event', {
      type: event.type,
      detail: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: 'Error procesando el evento' }, { status: 500 });
  }

  await markProcessed(event.id, event.type);

  return NextResponse.json({ received: true });
}
