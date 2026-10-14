import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripeClient } from '@/lib/stripe';
import { logger } from '@/lib/logger';
import { claimEvent, handleStripeEvent, releaseEvent } from '@/app/api/webhooks/stripe/handlers';

function errorDetail(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Stripe authenticates with the signature, so there is no session here. Any
 * DB or Stripe failure answers 500 and releases the event so Stripe retries
 * it; only a successfully processed event stays recorded in `stripe_events`.
 */
export async function POST(request: NextRequest) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripe || !webhookSecret) {
    return NextResponse.json({ error: 'Billing no configurado todavía' }, { status: 503 });
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Falta la firma de Stripe' }, { status: 400 });
  }

  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    logger.error('Invalid Stripe webhook signature', { detail: errorDetail(err) });
    return NextResponse.json({ error: 'Firma inválida' }, { status: 400 });
  }

  try {
    if ((await claimEvent(event)) === 'duplicate') {
      return NextResponse.json({ received: true, deduped: true });
    }
  } catch {
    return NextResponse.json({ error: 'Error procesando el evento' }, { status: 500 });
  }

  try {
    await handleStripeEvent(event, stripe);
  } catch (err) {
    logger.error('Error handling Stripe webhook event', { type: event.type, eventId: event.id, detail: errorDetail(err) });
    await releaseEvent(event.id);
    return NextResponse.json({ error: 'Error procesando el evento' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
