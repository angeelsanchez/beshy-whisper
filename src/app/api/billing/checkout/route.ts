import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getStripeClient } from '@/lib/stripe';
import { checkoutSchema } from '@/lib/schemas/billing';
import { BASE_URL } from '@/lib/constants';
import { TWA_COOKIE_NAME, isTwaCookieValue } from '@/lib/twa';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { getAffiliateCheckoutInfo } from '@/lib/referrals';
import { getFounderOffer } from '@/lib/founder-offer';

const PRICE_COLUMN = {
  monthly: 'stripe_price_id_monthly',
  semiannual: 'stripe_price_id_semiannual',
  annual: 'stripe_price_id_annual',
} as const;

const LIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'];

/**
 * A user who already pays must switch plans through the Stripe portal; a
 * second checkout would create a second, parallel subscription and charge
 * them twice.
 */
async function hasLivePaidSubscription(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('subscriptions')
    .select('stripe_subscription_id, status')
    .eq('user_id', userId)
    .maybeSingle();

  return Boolean(data?.stripe_subscription_id) && LIVE_SUBSCRIPTION_STATUSES.includes(String(data?.status));
}

const CHECKOUT_TERMS_ACCEPTANCE =
  `Acepto los [Términos y condiciones](${BASE_URL}/legal/terminos) y la [Política de privacidad](${BASE_URL}/legal/privacidad). ` +
  'Solicito expresamente que la suscripción empiece de inmediato. Si desisto en los 14 días siguientes, pagaré solo la parte proporcional ya disfrutada.';
const CHECKOUT_SUBMIT_NOTICE =
  'Suscripción con obligación de pago. Se renueva automáticamente al precio indicado; puedes cancelarla cuando quieras desde tu perfil.';

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  // Dentro de la app de Google Play no se venden contenidos digitales fuera de Play Billing.
  if (isTwaCookieValue(request.cookies.get(TWA_COOKIE_NAME)?.value)) {
    return NextResponse.json({ error: 'No disponible en esta versión de la app' }, { status: 403 });
  }

  const body = await request.json();
  const parsed = checkoutSchema.safeParse(body);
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

  const { planCode, interval, acknowledgeFounderOffer } = parsed.data;

  if (await hasLivePaidSubscription(session.user.id)) {
    return NextResponse.json(
      { error: 'Ya tienes una suscripción activa; cámbiala desde el portal de facturación' },
      { status: 409 }
    );
  }

  // Pagar antes del primer whisper deja sin plaza de fundador (activateUserIfNeeded
  // solo la concede sin fila en subscriptions): no se cobra sin que lo haya visto.
  if (acknowledgeFounderOffer !== true) {
    const founderOffer = await getFounderOffer(session.user.id);
    if (founderOffer) {
      return NextResponse.json(
        {
          error: 'Todavía puedes ser miembro fundador gratis publicando tu primer whisper',
          founderOfferAvailable: true,
          remaining: founderOffer.remaining,
        },
        { status: 409 }
      );
    }
  }

  const { data: plan, error: planError } = await supabaseAdmin
    .from('plans')
    .select(PRICE_COLUMN[interval])
    .eq('code', planCode)
    .maybeSingle();

  const priceId = plan ? (plan as Record<string, string | null>)[PRICE_COLUMN[interval]] : null;

  if (planError || !priceId) {
    if (planError) {
      logger.error('Error fetching plan for checkout', { detail: planError.message });
    }
    return NextResponse.json({ error: 'Billing no configurado todavía' }, { status: 503 });
  }

  const affiliate = await getAffiliateCheckoutInfo(session.user.id);
  const metadata: Record<string, string> = {
    user_id: session.user.id,
    plan_code: planCode,
    interval,
    ...(affiliate ? { ref_code: affiliate.code } : {}),
  };
  // Stripe rejects discounts together with allow_promotion_codes.
  const discountParams = affiliate?.promotionCodeId
    ? { discounts: [{ promotion_code: affiliate.promotionCodeId }] }
    : { allow_promotion_codes: true };

  try {
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: 'subscription',
      // Sin esto Stripe elige idioma por navegador; el país de facturación lo sigue
      // deduciendo por IP (la API no permite fijarlo sin un Customer con dirección).
      locale: 'es',
      billing_address_collection: 'auto',
      customer_email: session.user.email ?? undefined,
      client_reference_id: session.user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      ...discountParams,
      // Literal Stripe placeholder: Stripe substitutes the real id on redirect.
      success_url: `${BASE_URL}/suscripcion/confirmada?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/precios?checkout=cancelled`,
      metadata,
      subscription_data: { metadata },
      // Art. 98 y 102-103 TRLGDCU: consentimiento expreso, inicio inmediato del servicio
      // digital con renuncia al desistimiento, y botón con obligación de pago.
      consent_collection: { terms_of_service: 'required' },
      custom_text: {
        terms_of_service_acceptance: { message: CHECKOUT_TERMS_ACCEPTANCE },
        submit: { message: CHECKOUT_SUBMIT_NOTICE },
      },
    });

    await track(session.user.id, 'checkout_started', {
      planCode,
      interval,
      refCode: affiliate?.code ?? null,
      founderOfferAcknowledged: acknowledgeFounderOffer === true,
    });
    return NextResponse.json({ url: checkoutSession.url });
  } catch (error) {
    logger.error('Error creating Stripe checkout session', {
      userId: session.user.id,
      detail: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'No se pudo iniciar el pago' }, { status: 500 });
  }
}
