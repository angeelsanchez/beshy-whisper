-- Ciclo de vida de billing: expiración del trial propio (sin Stripe), aviso
-- previo de fin de trial y aviso legal de renovación (Ley 10/2025, art.
-- 97.1.p TRLGDCU: informar con >= 15 días de antelación del vencimiento y de
-- las consecuencias de no cancelar). Puramente aditivo e idempotente: solo
-- columnas nuevas NULL e índices parciales. Lo usan los crons
-- /api/cron/trial-expiry y /api/cron/renewal-reminders (src/lib/billing-lifecycle.ts).

-- Marca de "ya avisado de que el trial termina en 3 días" (una sola vez por trial).
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS trial_ending_notified_at TIMESTAMPTZ;

-- Marca de "ya avisado de que el trial ha terminado" (se fija en el mismo
-- UPDATE que baja la fila a Base, así que también sirve de auditoría).
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS trial_expired_notified_at TIMESTAMPTZ;

-- current_period_end del periodo cuyo aviso de renovación ya se envió. Un
-- periodo nuevo (current_period_end distinto) vuelve a habilitar el aviso.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS renewal_notified_period_end TIMESTAMPTZ;

-- Periodicidad de la suscripción de Stripe, necesaria para calcular el
-- importe del aviso de renovación. NULL = desconocida (filas anteriores a
-- esta migración, trials propios, fundadores); el webhook de Stripe debe
-- rellenarla.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS "interval" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_interval_check'
  ) THEN
    ALTER TABLE public.subscriptions
      ADD CONSTRAINT subscriptions_interval_check
      CHECK ("interval" IS NULL OR "interval" IN ('monthly', 'semiannual', 'annual'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_subscriptions_trialing_trial_end
  ON public.subscriptions(trial_end)
  WHERE status = 'trialing' AND stripe_subscription_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_active_period_end
  ON public.subscriptions(current_period_end)
  WHERE status = 'active' AND stripe_subscription_id IS NOT NULL AND cancel_at_period_end = false;
