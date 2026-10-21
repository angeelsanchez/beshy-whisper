'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { CircleAlert } from 'lucide-react';
import { TRIAL_DAYS, type BillingInterval, type Plan } from '@/lib/pricing';
import { logger } from '@/lib/logger';
import { useIsTwa } from '@/hooks/useIsTwa';
import FounderOfferSheet from '@/components/pricing/FounderOfferSheet';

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

type BillingResult =
  | { readonly kind: 'redirected' }
  | { readonly kind: 'failed'; readonly status: number }
  | { readonly kind: 'founderOffer'; readonly remaining: number };

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/** 409 de /api/billing/checkout cuando aún se puede conseguir plaza de fundador gratis. */
export function founderOfferRemaining(body: unknown): number | null {
  if (typeof body !== 'object' || body === null) return null;
  const { founderOfferAvailable, remaining } = body as Record<string, unknown>;
  if (founderOfferAvailable !== true || typeof remaining !== 'number' || remaining <= 0) return null;
  return remaining;
}

async function redirectToBilling(endpoint: string, body?: object): Promise<BillingResult> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const remaining = res.status === HTTP_CONFLICT ? founderOfferRemaining(await readJson(res)) : null;
    return remaining === null ? { kind: 'failed', status: res.status } : { kind: 'founderOffer', remaining };
  }
  const data: { url?: string } = await res.json();
  if (!data.url) return { kind: 'failed', status: 0 };
  globalThis.location.href = data.url;
  return { kind: 'redirected' };
}

export function loginHref(interval: BillingInterval): string {
  return `/login?callbackUrl=${encodeURIComponent(`/precios?interval=${interval}`)}`;
}

export default function PlanCta({ plan, interval }: PlanCtaProps) {
  const isTwa = useIsTwa();
  const { data: session, status } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [founderOffer, setFounderOffer] = useState<number | null>(null);
  const closeFounderOffer = useCallback((): void => setFounderOffer(null), []);
  const style = `${BASE} ${plan.code === 'pro' ? PRIMARY : SECONDARY}`;

  const run = async (endpoint: string, body?: object): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const result = await redirectToBilling(endpoint, body);
      if (result.kind === 'redirected') return;
      if (result.kind === 'founderOffer') setFounderOffer(result.remaining);
      else setError(ERROR_MESSAGES[result.status] ?? GENERIC_ERROR);
      setBusy(false);
    } catch (err) {
      logger.error('Billing redirect failed', { detail: err instanceof Error ? err.message : String(err) });
      setError(GENERIC_ERROR);
      setBusy(false);
    }
  };

  const checkout = (acknowledgeFounderOffer: boolean): Promise<void> =>
    run('/api/billing/checkout', {
      planCode: plan.code,
      interval,
      ...(acknowledgeFounderOffer ? { acknowledgeFounderOffer: true } : {}),
    });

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
    return <p className="text-center text-meta font-semibold">Eres miembro fundador: Pro de por vida</p>;
  }

  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} className={style} onClick={() => checkout(false)}>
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
      {founderOffer !== null && (
        <FounderOfferSheet
          remaining={founderOffer}
          onClose={closeFounderOffer}
          onPayAnyway={() => {
            setFounderOffer(null);
            void checkout(true);
          }}
        />
      )}
    </div>
  );
}
