'use client';

import { useState } from 'react';
import { Copy, Check, CircleAlert, Loader2 } from 'lucide-react';
import { useReferralDashboard, type AffiliateDashboardData } from '@/hooks/useReferralDashboard';

const COPIED_FEEDBACK_MS = 2000;
const CENTS_PER_EURO = 100;

function euros(cents: number): string {
  return (cents / CENTS_PER_EURO).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

function cardClasses(): string {
  return `rounded-lg p-4 space-y-3 border border-ink/10`;
}

function Stat({ label, value }: { readonly label: string; readonly value: string | number }) {
  return (
    <div className="text-center">
      <p className="font-semibold tabular-nums">{value}</p>
      <p className="text-meta text-ink/70">{label}</p>
    </div>
  );
}

function AffiliateSection({ affiliate }: { readonly affiliate: AffiliateDashboardData }) {
  return (
    <section className={cardClasses()} aria-labelledby="affiliate-heading">
      <h2 id="affiliate-heading" className="font-semibold">
        Panel de afiliado
      </h2>
      <p className="text-meta text-ink/70">
        Códigos: {affiliate.codes.join(', ') || '—'} · Comisión {affiliate.commissionPct}% sobre lo cobrado sin IVA, durante los 12 primeros meses de cada suscripción.
      </p>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Clics" value={affiliate.clicks} />
        <Stat label="Activaciones" value={affiliate.activations} />
        <Stat label="Suscripciones" value={affiliate.conversions} />
      </div>
      {affiliate.commissions.length === 0 ? (
        <p className="text-sm text-ink/70">Aún no hay comisiones.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-meta text-ink/70">
                <th className="py-1">Mes</th>
                <th className="py-1 text-right">Comisión</th>
                <th className="py-1 text-right">Devoluciones</th>
                <th className="py-1 text-right">A facturar</th>
              </tr>
            </thead>
            <tbody>
              {affiliate.commissions.map(row => (
                <tr key={row.period}>
                  <td className="py-1">{row.period}</td>
                  <td className="py-1 text-right">{euros(row.commissionCents)}</td>
                  <td className="py-1 text-right">{euros(row.clawbackCents)}</td>
                  <td className="py-1 text-right font-semibold">{euros(row.commissionCents - row.clawbackCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-meta text-ink/70">El pago es mensual, por transferencia, contra tu factura.</p>
    </section>
  );
}

export default function ReferralDashboard() {
  const { data, loading, creating, error, createInviteLink } = useReferralDashboard();
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <div className="flex justify-center py-8" role="status" aria-label="Cargando">
        <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.5} />
      </div>
    );
  }

  const copyLink = async (url: string): Promise<void> => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
  };

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          {error}
        </p>
      )}

      {data && (
        <section className={cardClasses()} aria-labelledby="invite-heading">
          <h2 id="invite-heading" className="font-semibold">
            Invita a alguien a escribir contigo
          </h2>
          <p className="text-sm text-ink/70">
            Cuando alguien entre con tu enlace y publique su primer whisper, te regalamos 1 mes de Plus
            (hasta {data.rewardsCap} al año).
          </p>

          {data.inviteUrl ? (
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded px-2 py-1.5 text-meta bg-ink/5">{data.inviteUrl}</code>
              <button
                type="button"
                onClick={() => void copyLink(data.inviteUrl as string)}
                className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-meta font-medium border border-ink text-ink active:opacity-60"
              >
                {copied ? <Check className="w-4 h-4" strokeWidth={1.5} /> : <Copy className="w-4 h-4" strokeWidth={1.5} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void createInviteLink()}
              disabled={creating}
              className="rounded-lg px-4 py-2 text-sm font-medium bg-ink text-canvas active:opacity-60 disabled:opacity-60"
            >
              {creating ? 'Creando…' : 'Crear mi enlace'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Amigos que ya escriben" value={data.invitedActivated} />
            <Stat label="Meses regalados este año" value={`${data.rewardsThisYear}/${data.rewardsCap}`} />
          </div>
          {data.rewardActiveUntil && (
            <p className="text-meta text-ink/70">Tienes Plus por invitaciones hasta el {formatDate(data.rewardActiveUntil)}.</p>
          )}
        </section>
      )}

      {data?.affiliate && <AffiliateSection affiliate={data.affiliate} />}
    </div>
  );
}
