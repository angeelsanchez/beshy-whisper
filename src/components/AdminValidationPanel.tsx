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

  if (loading) return <p className="text-sm text-gray-500">Cargando validación...</p>;
  if (error) return <div className="p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>;
  if (!data) return <p className="text-sm text-gray-400">Sin datos.</p>;

  const dauEntries = Object.entries(data.dauByFeature).sort(([, a], [, b]) => b - a);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">
          Usuarios activos por feature (últimos {data.windowDays} días)
        </h3>
        {dauEntries.length === 0 ? (
          <p className="text-sm text-gray-400">Sin eventos todavía.</p>
        ) : (
          <div className="space-y-1">
            {dauEntries.map(([name, count]) => (
              <div key={name} className="flex items-center justify-between text-sm p-2 bg-gray-50 rounded">
                <span className="text-gray-700">{name}</span>
                <span className="font-semibold text-gray-900">{count}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Funnel activación → prueba → pago</h3>
        <div className="flex gap-3 flex-wrap">
          <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
            Activados: <span className="font-semibold text-gray-900">{data.funnel.activated}</span>
          </div>
          <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
            En prueba: <span className="font-semibold text-gray-900">{data.funnel.trialing}</span>
          </div>
          <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
            Pagando: <span className="font-semibold text-gray-900">{data.funnel.subscribed}</span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Mezcla de planes</h3>
        <div className="flex gap-3 flex-wrap">
          {Object.entries(data.tierMix).map(([tier, count]) => (
            <div key={tier} className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
              {tier}: <span className="font-semibold text-gray-900">{count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
