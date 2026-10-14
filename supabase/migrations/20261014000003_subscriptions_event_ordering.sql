-- Orden de eventos de Stripe: `event.created` (segundos Unix) del último evento
-- aplicado a la suscripción de cada fila. El webhook descarta eventos más
-- antiguos para la misma suscripción, de modo que un `customer.subscription.updated`
-- reintentado tarde no resucita una suscripción ya cancelada.
-- Aditiva e idempotente. Debe aplicarse ANTES de desplegar el webhook que la lee
-- (src/app/api/webhooks/stripe/subscription-sync.ts): sin la columna, el select
-- falla y todos los eventos de suscripción responden 500 (Stripe los reintenta).

ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS last_event_created BIGINT;
