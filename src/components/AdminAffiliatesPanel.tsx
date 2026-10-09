'use client';

import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import { periodKey } from '@/utils/referral-helpers';

interface AdminAffiliate {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly commissionPct: number;
  readonly status: string;
  readonly codes: readonly string[];
  readonly activations: number;
  readonly conversions: number;
  readonly periodCommissionCents: number;
  readonly periodClawbackCents: number;
}

const CENTS_PER_EURO = 100;
const DEFAULT_COMMISSION_PCT = 10;

function euros(cents: number): string {
  return (cents / CENTS_PER_EURO).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

interface FormState {
  readonly name: string;
  readonly email: string;
  readonly code: string;
  readonly commissionPct: number;
  readonly isBusiness: boolean;
}

const EMPTY_FORM: FormState = { name: '', email: '', code: '', commissionPct: DEFAULT_COMMISSION_PCT, isBusiness: false };

export default function AdminAffiliatesPanel(): React.JSX.Element {
  const [period, setPeriod] = useState(periodKey(new Date()));
  const [affiliates, setAffiliates] = useState<AdminAffiliate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/affiliates?period=${encodeURIComponent(period)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error al cargar afiliados');
      setAffiliates(data.affiliates);
      setError('');
    } catch (err) {
      logger.error('Error loading affiliates', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudieron cargar los afiliados');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createAffiliate(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/admin/affiliates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          code: form.code,
          commissionPct: form.commissionPct,
          isBusiness: form.isBusiness,
          ...(form.email ? { email: form.email } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error al crear el afiliado');
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear el afiliado');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Mes
          <input
            type="month"
            value={period}
            onChange={e => setPeriod(e.target.value)}
            className="ml-2 border border-ink/20 bg-field rounded px-2 py-1"
          />
        </label>
        <a
          href={`/api/admin/affiliates/report?period=${encodeURIComponent(period)}`}
          className="text-sm underline"
          download
        >
          Descargar informe CSV del mes
        </a>
      </div>

      {loading ? (
        <p className="text-sm text-ink/60">Cargando…</p>
      ) : affiliates.length === 0 ? (
        <p className="text-sm text-ink/60">Todavía no hay afiliados.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-meta text-ink/60">
                <th className="py-1">Afiliado</th>
                <th className="py-1">Códigos</th>
                <th className="py-1 text-right">Activ.</th>
                <th className="py-1 text-right">Subs.</th>
                <th className="py-1 text-right">Comisión mes</th>
                <th className="py-1 text-right">A pagar</th>
              </tr>
            </thead>
            <tbody>
              {affiliates.map(affiliate => (
                <tr key={affiliate.id} className="border-t border-ink/10">
                  <td className="py-1">
                    {affiliate.name}
                    <span className="block text-meta text-ink/60">{affiliate.commissionPct}% · {affiliate.status}</span>
                  </td>
                  <td className="py-1">{affiliate.codes.join(', ')}</td>
                  <td className="py-1 text-right">{affiliate.activations}</td>
                  <td className="py-1 text-right">{affiliate.conversions}</td>
                  <td className="py-1 text-right">{euros(affiliate.periodCommissionCents)}</td>
                  <td className="py-1 text-right font-semibold">
                    {euros(affiliate.periodCommissionCents - affiliate.periodClawbackCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={e => void createAffiliate(e)} className="space-y-2 border-t border-ink/10 pt-4" aria-label="Nuevo afiliado">
        <h3 className="font-semibold text-sm">Nuevo afiliado</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input required placeholder="Nombre o razón social" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="border border-ink/20 bg-field rounded px-2 py-1 text-sm" />
          <input type="email" placeholder="Email (opcional)" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="border border-ink/20 bg-field rounded px-2 py-1 text-sm" />
          <input required placeholder="Código (p. ej. LUCIA10)" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} className="border border-ink/20 bg-field rounded px-2 py-1 text-sm" />
          <label className="text-sm flex items-center gap-2">
            Comisión %
            <input type="number" min={0} max={50} step={0.5} value={form.commissionPct} onChange={e => setForm({ ...form, commissionPct: Number(e.target.value) })} className="border border-ink/20 bg-field rounded px-2 py-1 w-20" />
          </label>
        </div>
        <label className="text-meta flex items-start gap-2">
          <input type="checkbox" checked={form.isBusiness} onChange={e => setForm({ ...form, isBusiness: e.target.checked })} />
          Confirmo que es autónomo o empresa y emitirá factura por sus comisiones (con IVA y retención IRPF).
        </label>
        <button type="submit" disabled={saving || !form.isBusiness} className="rounded bg-ink text-canvas px-3 py-1.5 text-sm disabled:opacity-60">
          {saving ? 'Creando…' : 'Crear afiliado'}
        </button>
      </form>
    </div>
  );
}
