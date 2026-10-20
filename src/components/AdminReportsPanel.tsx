'use client';

import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import type { AdminReport } from '@/lib/user-safety';
import type { ReportReason, ReportStatus } from '@/lib/schemas/user-safety';

const REASON_LABELS: Readonly<Record<ReportReason, string>> = {
  spam: 'Spam',
  acoso: 'Acoso',
  contenido_inapropiado: 'Contenido inapropiado',
  suplantacion: 'Suplantación',
  otro: 'Otro',
};

const STATUS_FILTERS: readonly { readonly key: ReportStatus; readonly label: string }[] = [
  { key: 'open', label: 'Abiertas' },
  { key: 'reviewed', label: 'Revisadas' },
  { key: 'actioned', label: 'Con acción' },
];

const ACTION_BUTTON_CLASS =
  'min-h-11 rounded-lg border border-ink/20 px-3 py-2 text-sm text-ink transition-opacity duration-150 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-60';

interface ReportAction {
  readonly reportId: string;
  readonly status: 'reviewed' | 'actioned';
  readonly hideEntry: boolean;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
}

function ReportItem({ report, busy, onAction }: {
  readonly report: AdminReport;
  readonly busy: boolean;
  readonly onAction: (action: ReportAction) => void;
}): React.JSX.Element {
  const targetLabel = report.target.name ?? report.target.alias ?? report.target.id;
  return (
    <li className="border-b border-ink/10 py-3 last:border-b-0">
      <p className="text-sm text-ink">
        <span className="font-medium">{REASON_LABELS[report.reason]}</span> · {targetLabel}
        {report.target.alias ? ` (@${report.target.alias})` : ''}
      </p>
      <p className="text-meta text-ink/70">
        Denunciado por @{report.reporter.alias ?? report.reporter.id} · {formatDate(report.createdAt)}
      </p>
      {report.details && <p className="mt-1 text-sm text-ink/70">{report.details}</p>}
      {report.entry && (
        <blockquote className="mt-2 max-w-[65ch] whitespace-pre-wrap break-words border-l border-ink/20 pl-3 font-reading text-sm text-ink">
          {report.entry.mensaje}
          {report.entry.hiddenAt && <span className="mt-1 block text-meta text-ink/60">Oculto</span>}
        </blockquote>
      )}
      {report.status === 'open' && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={() => onAction({ reportId: report.id, status: 'reviewed', hideEntry: false })}
            className={ACTION_BUTTON_CLASS}
          >
            Marcar revisada
          </button>
          {report.entry && !report.entry.hiddenAt && (
            <button
              disabled={busy}
              onClick={() => onAction({ reportId: report.id, status: 'actioned', hideEntry: true })}
              className={ACTION_BUTTON_CLASS}
            >
              Ocultar whisper
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export default function AdminReportsPanel(): React.JSX.Element {
  const [status, setStatus] = useState<ReportStatus>('open');
  const [reports, setReports] = useState<readonly AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (filter: ReportStatus): Promise<void> => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/reports?status=${filter}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Error al cargar denuncias');
      setReports(body.reports ?? []);
    } catch (err) {
      logger.error('Error loading admin reports', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudieron cargar las denuncias');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [status, load]);

  const handleAction = async (action: ReportAction): Promise<void> => {
    setBusyId(action.reportId);
    setError('');
    try {
      const res = await fetch('/api/admin/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      setReports((prev) => prev.filter((r) => r.id !== action.reportId));
    } catch (err) {
      logger.error('Error updating report', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudo actualizar la denuncia');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar denuncias">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setStatus(f.key)}
            aria-pressed={status === f.key}
            className={`min-h-11 rounded-full px-3 text-sm transition-opacity duration-150 active:opacity-60 ${
              status === f.key ? 'bg-ink text-canvas' : 'text-ink/70'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}

      {loading ? (
        <p className="text-sm text-ink/70">Cargando denuncias…</p>
      ) : reports.length === 0 ? (
        <p className="text-sm text-ink/70">No hay denuncias.</p>
      ) : (
        <ul className="rounded-xl bg-field px-4">
          {reports.map((report) => (
            <ReportItem key={report.id} report={report} busy={busyId === report.id} onAction={handleAction} />
          ))}
        </ul>
      )}
    </div>
  );
}
