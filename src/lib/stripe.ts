import Stripe from 'stripe';

let cachedClient: Stripe | null = null;

/**
 * Único punto de construcción del cliente Stripe (evita duplicar
 * `new Stripe(...)` en cada ruta, mismo criterio que push-notify.ts con
 * VAPID). Devuelve `null` mientras STRIPE_SECRET_KEY no exista — todas las
 * rutas de billing deben comprobar esto y responder 503, nunca asumir que
 * Stripe está configurado.
 */
export function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;

  if (!cachedClient) {
    cachedClient = new Stripe(secretKey);
  }

  return cachedClient;
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}
