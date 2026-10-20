import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getStripeClient } from '@/lib/stripe';
import { BASE_URL } from '@/lib/constants';
import { logger } from '@/lib/logger';

export async function POST(_request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json({ error: 'Billing no configurado todavía' }, { status: 503 });
  }

  const { data: subscription, error } = await supabaseAdmin
    .from('subscriptions')
    .select('stripe_customer_id')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (error) {
    logger.error('Error fetching subscription for billing portal', { detail: error.message });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  if (!subscription?.stripe_customer_id) {
    return NextResponse.json({ error: 'No tienes una suscripción de pago activa' }, { status: 404 });
  }

  try {
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id,
      return_url: `${BASE_URL}/profile?billing=updated`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err) {
    logger.error('Error creating Stripe billing portal session', {
      userId: session.user.id,
      detail: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: 'No se pudo abrir el portal de facturación' }, { status: 500 });
  }
}
