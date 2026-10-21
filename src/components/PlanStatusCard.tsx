'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Check, CircleAlert } from 'lucide-react';
import type { UserPlanResponse } from '@/lib/founder-offer';
import { logger } from '@/lib/logger';
import { useIsTwa } from '@/hooks/useIsTwa';
import { FIRST_WHISPER_PATH, remainingSlotsLabel } from '@/lib/pricing';
import {
  PLAN_LABELS,
  TWA_SUBSCRIPTION_NOTICE,
  describePlanStatus,
  filenameFromDisposition,
  getPricingHref,
} from '@/lib/upgrade';

const HTTP_TOO_MANY = 429;
const GENERIC_ERROR = 'Algo ha fallado. Inténtalo de nuevo.';
const EXPORT_RATE_ERROR = 'Ya has descargado tus datos hace un momento. Inténtalo en un minuto.';
const PORTAL_ERROR = 'No se pudo abrir la gestión de la suscripción.';

const PRIMARY = 'rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:opacity-40';
const SECONDARY = 'rounded-full border border-ink px-5 py-2.5 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:opacity-40';

type Busy = 'portal' | 'export' | null;

const BILLING_RETURN_PARAM = 'billing';
const BILLING_RETURN_VALUE = 'updated';

/** `?billing=updated` (return_url del portal de Stripe): lo consume una sola vez y limpia la URL. */
function consumeBillingReturn(): boolean {
  const { pathname, search, hash } = globalThis.location;
  const params = new URLSearchParams(search);
  if (params.get(BILLING_RETURN_PARAM) !== BILLING_RETURN_VALUE) return false;
  params.delete(BILLING_RETURN_PARAM);
  const query = params.toString();
  globalThis.history.replaceState(globalThis.history.state, '', `${pathname}${query ? `?${query}` : ''}${hash}`);
  return true;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function downloadMyData(): Promise<string | null> {
  const res = await fetch('/api/user/export');
  if (res.status === HTTP_TOO_MANY) return EXPORT_RATE_ERROR;
  if (!res.ok) return GENERIC_ERROR;
  triggerDownload(await res.blob(), filenameFromDisposition(res.headers.get('Content-Disposition')));
  return null;
}

async function openBillingPortal(): Promise<string | null> {
  const res = await fetch('/api/billing/portal', { method: 'POST' });
  if (!res.ok) return PORTAL_ERROR;
  const data: { url?: string } = await res.json();
  if (!data.url) return PORTAL_ERROR;
  globalThis.location.href = data.url;
  return null;
}

interface PlanStatusCardProps {
  readonly showDataExport?: boolean;
}

/**
 * Tarjeta del propio perfil: plan, estado, gestionar/ver planes y descarga de datos.
 * Dentro de la TWA solo muestra el plan y una línea neutra: sin enlaces ni portal de pago.
 */
export default function PlanStatusCard({ showDataExport = true }: PlanStatusCardProps = {}) {
  const isTwa = useIsTwa();
  const pricingHref = getPricingHref(isTwa);
  const [summary, setSummary] = useState<UserPlanResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [exported, setExported] = useState(false);
  const { update } = useSession();

  useEffect(() => {
    if (consumeBillingReturn()) void update({ refreshEntitlements: true });
    // update is stable across renders; run once per page load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/user/plan', { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error(`status ${res.status}`);
        setSummary((await res.json()) as UserPlanResponse);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        logger.warn('Plan summary unavailable', { detail: err instanceof Error ? err.message : String(err) });
        setLoadFailed(true);
      });
    return () => controller.abort();
  }, []);

  const run = async (kind: Exclude<Busy, null>, action: () => Promise<string | null>): Promise<void> => {
    setBusy(kind);
    setError(null);
    setExported(false);
    try {
      const failure = await action();
      setError(failure);
      if (!failure && kind === 'export') setExported(true);
    } catch (err) {
      logger.error('Plan card action failed', { kind, detail: err instanceof Error ? err.message : String(err) });
      setError(GENERIC_ERROR);
    } finally {
      setBusy(null);
    }
  };

  const showPortal = summary?.hasStripeCustomer === true;
  const showPricing = !showPortal && summary?.isFounder !== true;
  const founderOffer = summary?.founderOffer ?? null;

  return (
    <section aria-labelledby="plan-status-title" className="mb-6 rounded-xl bg-field p-5 text-ink">
      <p className="text-meta text-ink/70">Tu plan</p>
      <h2 id="plan-status-title" className="text-heading font-semibold">
        {summary ? PLAN_LABELS[summary.planCode] : loadFailed ? 'No disponible' : 'Cargando…'}
      </h2>
      {summary && <p className="mt-1 text-sm text-ink/70">{describePlanStatus(summary, { isTwa })}</p>}

      {isTwa && summary?.hasStripeCustomer && <p className="mt-3 text-sm text-ink/70">{TWA_SUBSCRIPTION_NOTICE}</p>}

      {founderOffer && (
        <p className="mt-3 text-sm">
          Todavía puedes ser miembro fundador: publica tu primer whisper y tendrás Pro gratis de por vida (
          <span className="tabular-nums">{remainingSlotsLabel(founderOffer.remaining)}</span>).{' '}
          <Link href={FIRST_WHISPER_PATH} className="font-medium underline underline-offset-4">
            Escribir mi primer whisper
          </Link>
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {!isTwa && showPortal && (
          <button type="button" className={PRIMARY} disabled={busy !== null} onClick={() => run('portal', openBillingPortal)}>
            {busy === 'portal' ? 'Abriendo…' : 'Gestionar suscripción'}
          </button>
        )}
        {showPricing && pricingHref && (
          <Link href={pricingHref} className={`${PRIMARY} text-center`}>
            Ver planes
          </Link>
        )}
        {showDataExport && (
          <button type="button" className={SECONDARY} disabled={busy !== null} onClick={() => run('export', downloadMyData)}>
            {busy === 'export' ? 'Preparando…' : 'Descargar mis datos'}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 flex items-center gap-2 text-sm font-medium">
          <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {error}
        </p>
      )}
      {exported && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm">
          <Check className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          Tus datos se han descargado en JSON.
        </p>
      )}
    </section>
  );
}
