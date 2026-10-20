'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { CircleAlert } from 'lucide-react';
import { TRIAL_DAYS, type BillingInterval, type Plan } from '@/lib/pricing';
import { logger } from '@/lib/logger';
import { useIsTwa } from '@/hooks/useIsTwa';

interface PlanCtaProps {
  readonly plan: Plan;
  readonly interval: BillingInterval;
}

const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVICE_UNAVAILABLE = 503;

const ERROR_MESSAGES: Record<number, string> = {
  [HTTP_CONFLICT]: 'Ya tienes una suscripción activa. Cambia de plan desde "Gestionar suscripción".',
  [HTTP_NOT_FOUND]: 'Todavía no tienes una suscripción de pago que gestionar.',
  [HTTP_SERVICE_UNAVAILABLE]: 'Los pagos todavía no están disponibles. Inténtalo más tarde.',
};
const GENERIC_ERROR = 'No se pudo abrir el pago. Inténtalo de nuevo.';

const PRIMARY = 'bg-ink text-canvas hover:bg-ink-hover';
const SECONDARY = 'border border-ink text-ink';
const BASE = 'block w-full text-center px-6 py-3 rounded-full font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:opacity-40';

async function redirectToBilling(endpoint: string, body?: object): Promise<number | null> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) return res.status;
  const data: { url?: string } = await res.json();
  if (!data.url) return 0;
  globalThis.location.href = data.url;
  return null;
}

export function loginHref(interval: BillingInterval): string {
  return `/login?callbackUrl=${encodeURIComponent(`/precios?interval=${interval}`)}`;
}

export default function PlanCta({ plan, interval }: PlanCtaProps) {
  const isTwa = useIsTwa();
  const { data: session, status } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const style = `${BASE} ${plan.code === 'pro' ? PRIMARY : SECONDARY}`;

  const run = async (endpoint: string, body?: object): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const failedStatus = await redirectToBilling(endpoint, body);
      if (failedStatus !== null) {
        setError(ERROR_MESSAGES[failedStatus] ?? GENERIC_ERROR);
        setBusy(false);
      }
    } catch (err) {
      logger.error('Billing redirect failed', { detail: err instanceof Error ? err.message : String(err) });
      setError(GENERIC_ERROR);
      setBusy(false);
    }
  };

  if (isTwa) return null;

  if (status === 'loading') {
    return <button type="button" disabled className={style}>Cargando…</button>;
  }

  if (status !== 'authenticated') {
    const label = plan.code === 'free' ? 'Empezar gratis' : `Probar ${TRIAL_DAYS} días gratis`;
    return <Link href={plan.code === 'free' ? '/login' : loginHref(interval)} className={style}>{label}</Link>;
  }

  if (plan.code === 'free') {
    return <Link href="/feed" className={style}>Ir a la app</Link>;
  }

  if (session.user.isFounder) {
    return <p className="text-center text-meta font-semibold">Eres fundador: Pro de por vida</p>;
  }

  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} className={style}
        onClick={() => run('/api/billing/checkout', { planCode: plan.code, interval })}>
        {busy ? 'Abriendo el pago…' : `Suscribirme a ${plan.name}`}
      </button>
      {session.user.plan !== 'free' && (
        <button type="button" disabled={busy} onClick={() => run('/api/billing/portal')}
          className="block w-full text-center text-meta text-ink/70 underline underline-offset-4 hover:text-ink">
          Gestionar suscripción
        </button>
      )}
      {error && (
        <p role="alert" className="flex items-center justify-center gap-2 text-meta font-medium">
          <CircleAlert size={18} strokeWidth={1.5} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
