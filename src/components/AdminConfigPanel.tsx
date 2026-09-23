'use client';

import { useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import type { AppConfigKey } from '@/lib/schemas/admin-config';

interface ConfigRow {
  readonly key: AppConfigKey;
  readonly value: number | boolean;
  readonly updated_at: string;
}

const CONFIG_LABELS: Record<AppConfigKey, string> = {
  founders_cap: 'Cupo de fundadores',
  founders_enabled: 'Programa de fundadores activo',
  trial_days: 'Días de prueba gratuita',
};

export default function AdminConfigPanel(): React.JSX.Element {
  const [config, setConfig] = useState<ConfigRow[]>([]);
  const [foundersClaimed, setFoundersClaimed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<AppConfigKey | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadConfig();
  }, []);

  async function loadConfig(): Promise<void> {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/config');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error al cargar configuración');
      setConfig(data.config);
      setFoundersClaimed(data.foundersClaimed);
    } catch (err) {
      logger.error('Error loading admin config', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudo cargar la configuración');
    } finally {
      setLoading(false);
    }
  }

  async function updateValue(key: AppConfigKey, value: number | boolean): Promise<void> {
    setSavingKey(key);
    setError('');
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? 'Error al guardar');
      }
      await loadConfig();
    } catch (err) {
      logger.error('Error updating admin config', { key, detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudo guardar el cambio');
    } finally {
      setSavingKey(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-gray-500">Cargando configuración...</p>;
  }

  return (
    <div className="space-y-3">
      {error && <div className="p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}
      <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
        Fundadores reclamados: <span className="font-semibold text-gray-900">{foundersClaimed}</span>
      </div>
      {config.map(row => (
        <div key={row.key} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
          <div>
            <p className="text-sm font-medium text-gray-900">{CONFIG_LABELS[row.key]}</p>
            <p className="text-xs text-gray-400">Actualizado: {new Date(row.updated_at).toLocaleString('es-ES')}</p>
          </div>
          {typeof row.value === 'boolean' ? (
            <button
              onClick={() => updateValue(row.key, !row.value)}
              disabled={savingKey === row.key}
              className={`text-xs px-3 py-1.5 rounded font-medium ${
                row.value ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
              }`}
            >
              {row.value ? 'Activado' : 'Desactivado'}
            </button>
          ) : (
            <input
              type="number"
              min={0}
              defaultValue={row.value}
              disabled={savingKey === row.key}
              onBlur={e => {
                const next = Number(e.target.value);
                if (!Number.isNaN(next) && next !== row.value) void updateValue(row.key, next);
              }}
              className="w-20 text-sm text-right border border-gray-300 rounded px-2 py-1"
            />
          )}
        </div>
      ))}
    </div>
  );
}
