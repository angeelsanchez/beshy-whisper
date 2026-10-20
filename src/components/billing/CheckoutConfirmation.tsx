'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, CircleAlert } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import { PLAN_LABELS, PRICING_PATH, formatPlanDate } from '@/lib/upgrade';
import { unlockedFeatureLines } from '@/components/billing/unlock-lines';
import {
  useCheckoutConfirmation,
  type ConfirmationErrorReason,
  type ConfirmedPlan,
} from '@/components/billing/useCheckoutConfirmation';

export const AUTO_REDIRECT_MS = 6000;
const AUTO_REDIRECT_SECONDS = AUTO_REDIRECT_MS / 1000;
export const TODAY_PATH = '/habits';
const TOWN_PATH = '/pueblo';
const PROFILE_PATH = '/profile';
const LOGIN_PATH = '/login';

const PRIMARY =
  'rounded-full bg-ink px-6 py-3 text-center text-sm font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60';
const SECONDARY =
  'rounded-full border border-ink px-6 py-3 text-center text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60';
const TEXT_LINK = 'font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';

function renewalLine(plan: ConfirmedPlan): string {
  if (!plan.currentPeriodEnd) return 'Tu suscripción está activa.';
  const date = formatPlanDate(plan.currentPeriodEnd);
  return plan.status === 'trialing' ? `Prueba hasta el ${date}.` : `Se renueva el ${date}.`;
}

function Sheet({ children }: { readonly children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 text-ink">
      <section aria-labelledby="checkout-confirmation-title" className="rounded-xl bg-field p-6">
        {children}
      </section>
    </div>
  );
}

function Title({ children }: { readonly children: ReactNode }) {
  return (
    <h1 id="checkout-confirmation-title" className="text-title font-semibold">
      {children}
    </h1>
  );
}

function Waiting({ title, detail }: { readonly title: string; readonly detail: string }) {
  return (
    <Sheet>
      <div role="status">
        <Title>{title}</Title>
        <p className="mt-2 text-sm text-ink/70">{detail}</p>
      </div>
    </Sheet>
  );
}

function Processing() {
  return (
    <Sheet>
      <Title>Tu pago se está procesando; te avisaremos</Title>
      <p className="mt-2 text-sm text-ink/70">Algunos métodos de pago tardan un poco más. Cuando se confirme, verás tu plan en tu perfil.</p>
      <p className="mt-5 text-sm">
        <Link href={PROFILE_PATH} className={TEXT_LINK}>
          Ir a tu perfil
        </Link>
      </p>
    </Sheet>
  );
}

function ConfirmationError({ reason, isTwa }: { readonly reason: ConfirmationErrorReason; readonly isTwa: boolean }) {
  const signedOut = reason === 'signed_out';
  const fallback = isTwa ? { href: PROFILE_PATH, label: 'Ir a tu perfil' } : { href: PRICING_PATH, label: 'Volver a precios' };
  const link = signedOut ? { href: LOGIN_PATH, label: 'Iniciar sesión' } : fallback;
  return (
    <Sheet>
      <div role="alert">
        <CircleAlert size={24} strokeWidth={1.5} aria-hidden="true" />
        <Title>{signedOut ? 'Inicia sesión para ver tu suscripción' : 'No hemos podido confirmar este pago'}</Title>
      </div>
      <p className="mt-2 text-sm text-ink/70">
        {signedOut
          ? 'Entra con la misma cuenta con la que has pagado.'
          : 'Si se ha completado, tu plan se activará en unos minutos y lo verás en tu perfil.'}
      </p>
      <p className="mt-5 text-sm">
        <Link href={link.href} className={TEXT_LINK}>
          {link.label}
        </Link>
      </p>
    </Sheet>
  );
}

function useAutoRedirect(): { readonly scheduled: boolean; readonly cancel: () => void } {
  const router = useRouter();
  const [cancelled, setCancelled] = useState(false);
  const scheduled = !cancelled;

  useEffect(() => {
    if (!scheduled) return;
    const timer = setTimeout(() => router.replace(TODAY_PATH), AUTO_REDIRECT_MS);
    return () => clearTimeout(timer);
  }, [scheduled, router]);

  return { scheduled, cancel: () => setCancelled(true) };
}

function Confirmed({ plan }: { readonly plan: ConfirmedPlan }) {
  const redirect = useAutoRedirect();
  const lines = unlockedFeatureLines(plan.planCode);

  return (
    <Sheet>
      <div role="status">
        <Check size={24} strokeWidth={1.5} aria-hidden="true" />
        <Title>Ya tienes {PLAN_LABELS[plan.planCode]}</Title>
        <p className="mt-1 text-sm text-ink/70">{renewalLine(plan)}</p>
      </div>

      <ul className="mt-5 space-y-2 border-t border-ink/10 pt-4 text-sm" aria-label="Lo que desbloqueas">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link href={TODAY_PATH} className={PRIMARY}>
          Empezar
        </Link>
        <Link href={TOWN_PATH} className={SECONDARY}>
          Ver tu pueblo
        </Link>
      </div>

      {redirect.scheduled && (
        <p className="mt-4 text-meta text-ink/60">
          Te llevamos a Hoy en {AUTO_REDIRECT_SECONDS} s ·{' '}
          <button type="button" onClick={redirect.cancel} className={TEXT_LINK}>
            Quedarme aquí
          </button>
        </p>
      )}
    </Sheet>
  );
}

/**
 * Destino de `success_url` de Stripe Checkout. Confirma el pago al momento
 * (sin esperar al webhook) y lleva a Hoy. Dentro de la TWA no debería
 * alcanzarse; si ocurre, no enlaza a precios.
 */
export default function CheckoutConfirmation({ sessionId }: { readonly sessionId: string | null }) {
  const isTwa = useIsTwa();
  const state = useCheckoutConfirmation(sessionId);

  switch (state.phase) {
    case 'loading':
      return <Waiting title="Confirmando tu suscripción…" detail="Un momento." />;
    case 'pending':
      return <Waiting title="Estamos confirmando tu pago…" detail="Solo tarda unos segundos." />;
    case 'processing':
      return <Processing />;
    case 'error':
      return <ConfirmationError reason={state.reason} isTwa={isTwa} />;
    case 'active':
      return <Confirmed plan={state.plan} />;
  }
}
