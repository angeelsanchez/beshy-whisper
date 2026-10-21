'use client';

import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import { SUPPORT_CATEGORY_LABELS } from '@/lib/support-contact';
import type { AdminSupportMessage } from '@/lib/support';
import type { SupportStatus } from '@/lib/schemas/support';

const STATUS_FILTERS: readonly { readonly key: SupportStatus; readonly label: string }[] = [
  { key: 'open', label: 'Abiertos' },
  { key: 'answered', label: 'Respondidos' },
  { key: 'closed', label: 'Cerrados' },
];

const ACTION_BUTTON_CLASS =
  'min-h-11 rounded-lg border border-ink/20 px-3 py-2 text-sm text-ink transition-opacity duration-150 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-60';

const REPLY_SUBJECT = 'Tu mensaje a BESHY Whisper';

type SupportAction = { readonly id: string; readonly status: Exclude<SupportStatus, 'open'> };

function formatDate(value: string): string {
  return new Date(value).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
}

function senderLabel(message: AdminSupportMessage): string {
  if (!message.user) return 'Invitado';
  return message.user.alias ? `@${message.user.alias}` : 'Cuenta sin alias';
}

function SupportItem({ message, busy, onAction }: {
  readonly message: AdminSupportMessage;
  readonly busy: boolean;
  readonly onAction: (action: SupportAction) => void;
}): React.JSX.Element {
  return (
    <li className="border-b border-ink/10 py-3 last:border-b-0">
      <p className="text-sm text-ink">
        <span className="font-medium">{SUPPORT_CATEGORY_LABELS[message.category]}</span> · {senderLabel(message)}
      </p>
      <p className="text-meta text-ink/70">
        {formatDate(message.createdAt)}
        {message.email && (
          <>
            {' · '}
            <a
              href={`mailto:${message.email}?subject=${encodeURIComponent(REPLY_SUBJECT)}`}
              className="break-all underline underline-offset-4"
            >
              {message.email}
            </a>
          </>
        )}
        {!message.email && ' · sin email'}
      </p>
      <p className="mt-2 max-w-[65ch] whitespace-pre-wrap break-words text-sm text-ink">{message.message}</p>
      {message.status !== 'closed' && (
        <div className="mt-2 flex flex-wrap gap-2">
          {message.status === 'open' && (
            <button disabled={busy} onClick={() => onAction({ id: message.id, status: 'answered' })} className={ACTION_BUTTON_CLASS}>
              Marcar respondido
            </button>
          )}
          <button disabled={busy} onClick={() => onAction({ id: message.id, status: 'closed' })} className={ACTION_BUTTON_CLASS}>
            Cerrar
          </button>
        </div>
      )}
    </li>
  );
}

export default function AdminSupportPanel(): React.JSX.Element {
  const [status, setStatus] = useState<SupportStatus>('open');
  const [messages, setMessages] = useState<readonly AdminSupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (filter: SupportStatus): Promise<void> => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/support?status=${filter}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `status ${res.status}`);
      setMessages(body.messages ?? []);
    } catch (err) {
      logger.error('Error loading support messages', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudieron cargar los mensajes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [status, load]);

  const handleAction = async (action: SupportAction): Promise<void> => {
    setBusyId(action.id);
    setError('');
    try {
      const res = await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      setMessages((prev) => prev.filter((m) => m.id !== action.id));
    } catch (err) {
      logger.error('Error updating support message', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudo actualizar el mensaje');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar mensajes de soporte">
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
        <p className="text-sm text-ink/70">Cargando mensajes…</p>
      ) : messages.length === 0 ? (
        <p className="text-sm text-ink/70">No hay mensajes.</p>
      ) : (
        <ul className="rounded-xl bg-field px-4">
          {messages.map((message) => (
            <SupportItem key={message.id} message={message} busy={busyId === message.id} onAction={handleAction} />
          ))}
        </ul>
      )}
    </div>
  );
}
