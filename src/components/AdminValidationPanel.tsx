'use client';

import { useEffect, useState } from 'react';
import { logger } from '@/lib/logger';

interface ValidationData {
  readonly windowDays: number;
  readonly dauByFeature: Record<string, number>;
  readonly funnel: { activated: number; trialing: number; subscribed: number };
  readonly tierMix: Record<string, number>;
}

export default function AdminValidationPanel(): React.JSX.Element {
  const [data, setData] = useState<ValidationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/validation')
      .then(async res => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? 'Error al cargar validación');
        setData(body);
      })
      .catch(err => {
        logger.error('Error loading admin validation', { detail: err instanceof Error ? err.message : String(err) });
        setError('No se pudieron cargar los datos de validación');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-sm text-ink/60">Cargando validación...</p>;
  if (error) return <p role="alert" className="text-sm font-medium text-ink">{error}</p>;
  if (!data) return <p className="text-sm text-ink/60">Sin datos.</p>;

  const dauEntries = Object.entries(data.dauByFeature).sort(([, a], [, b]) => b - a);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-ink mb-2">
          Usuarios activos por feature (últimos {data.windowDays} días)
        </h3>
        {dauEntries.length === 0 ? (
          <p className="text-sm text-ink/60">Sin eventos todavía.</p>
        ) : (
          <div className="space-y-1">
            {dauEntries.map(([name, count]) => (
              <div key={name} className="flex items-center justify-between text-sm py-2 border-b border-ink/10">
                <span className="text-ink">{name}</span>
                <span className="font-semibold text-ink">{count}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-ink mb-2">Funnel activación → prueba → pago</h3>
        <div className="flex gap-3 flex-wrap">
          <div className="py-1 text-sm text-ink/70">
            Activados: <span className="font-semibold text-ink">{data.funnel.activated}</span>
          </div>
          <div className="py-1 text-sm text-ink/70">
            En prueba: <span className="font-semibold text-ink">{data.funnel.trialing}</span>
          </div>
          <div className="py-1 text-sm text-ink/70">
            Pagando: <span className="font-semibold text-ink">{data.funnel.subscribed}</span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-ink mb-2">Mezcla de planes</h3>
        <div className="flex gap-3 flex-wrap">
          {Object.entries(data.tierMix).map(([tier, count]) => (
            <div key={tier} className="py-1 text-sm text-ink/70">
              {tier}: <span className="font-semibold text-ink">{count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
