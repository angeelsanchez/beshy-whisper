'use client';

import { useEffect, useState } from 'react';
import { logger } from '@/lib/logger';

interface SubscriptionRow {
  readonly user_id: string;
  readonly plan_code: string;
  readonly status: string;
  readonly trial_end: string | null;
  readonly current_period_end: string | null;
  readonly cancel_at_period_end: boolean;
  readonly updated_at: string;
  readonly users: { alias: string; bsy_id: string } | null;
}

const STATUS_LABELS: Record<string, string> = {
  none: 'Sin suscripción',
  trialing: 'Prueba',
  active: 'Activa',
  past_due: 'Pago pendiente',
  canceled: 'Cancelada',
};

export default function AdminSubscriptionsPanel(): React.JSX.Element {
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [tierMix, setTierMix] = useState<Record<string, number>>({});
  const [foundersClaimed, setFoundersClaimed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/subscriptions')
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Error al cargar suscripciones');
        setSubscriptions(data.subscriptions);
        setTierMix(data.tierMix);
        setFoundersClaimed(data.foundersClaimed);
      })
      .catch(err => {
        logger.error('Error loading admin subscriptions', { detail: err instanceof Error ? err.message : String(err) });
        setError('No se pudieron cargar las suscripciones');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-sm text-ink/60">Cargando suscripciones...</p>;
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}
      <div className="flex gap-3 flex-wrap">
        <div className="py-1 text-sm text-ink/70">
          Fundadores: <span className="font-semibold text-ink">{foundersClaimed}</span>
        </div>
        {Object.entries(tierMix).map(([tier, count]) => (
          <div key={tier} className="py-1 text-sm text-ink/70">
            {tier}: <span className="font-semibold text-ink">{count}</span>
          </div>
        ))}
      </div>
      {subscriptions.length === 0 ? (
        <p className="text-sm text-ink/60">Todavía no hay ninguna suscripción registrada.</p>
      ) : (
        <div className="divide-y divide-ink/10 border-y border-ink/10">
          {subscriptions.map(sub => (
            <div key={sub.user_id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <p className="font-medium text-ink">{sub.users?.alias ?? sub.user_id}</p>
                <p className="text-meta text-ink/60">
                  {sub.plan_code} · {STATUS_LABELS[sub.status] ?? sub.status}
                  {sub.trial_end ? ` · prueba hasta ${new Date(sub.trial_end).toLocaleDateString('es-ES')}` : ''}
                </p>
              </div>
              {sub.cancel_at_period_end && (
                <span className="text-meta text-ink border border-ink/20 px-2 py-0.5 rounded-full">Cancela al final del periodo</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
