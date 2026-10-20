import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { getStripeClient } from '@/lib/stripe';
import { confirmCheckout, confirmCheckoutSchema } from '@/lib/billing-confirm';
import { logger } from '@/lib/logger';

/**
 * Called by /suscripcion/confirmada right after Stripe Checkout, so the plan is
 * active before the webhook lands. The webhook still runs and is idempotent.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = confirmCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json({ error: 'Billing no configurado todavía' }, { status: 503 });
  }

  try {
    const outcome = await confirmCheckout({ stripe, sessionId: parsed.data.sessionId, userId: session.user.id });
    switch (outcome.kind) {
      case 'active':
        return NextResponse.json({
          planCode: outcome.planCode,
          status: outcome.status,
          currentPeriodEnd: outcome.currentPeriodEnd,
        });
      case 'pending':
        return NextResponse.json({ pending: true });
      case 'forbidden':
        logger.warn('Checkout confirmation for a session owned by another user', { userId: session.user.id });
        return NextResponse.json({ error: 'Este pago no corresponde a tu cuenta' }, { status: 403 });
      case 'expired':
        return NextResponse.json({ error: 'La sesión de pago ha caducado' }, { status: 410 });
      case 'not_found':
        return NextResponse.json({ error: 'Sesión de pago no encontrada' }, { status: 404 });
    }
  } catch (error) {
    logger.error('Error confirming Stripe checkout session', {
      userId: session.user.id,
      detail: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'No se pudo confirmar el pago' }, { status: 500 });
  }
}
