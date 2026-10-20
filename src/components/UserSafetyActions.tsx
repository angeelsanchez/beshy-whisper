'use client';

import BodyPortal from '@/components/BodyPortal';
import { useRef, useState } from 'react';
import { Ban, Check, CircleAlert, Ellipsis, Flag, UserCheck } from 'lucide-react';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { logger } from '@/lib/logger';
import { MAX_REPORT_DETAILS_LENGTH, REPORT_REASONS, type ReportReason } from '@/lib/schemas/user-safety';

const ICON_SIZE = 18;
const MENU_ICON_SIZE = 16;
const ICON_STROKE_WIDTH = 1.5;

const REASON_LABELS: Readonly<Record<ReportReason, string>> = {
  spam: 'Spam',
  acoso: 'Acoso',
  contenido_inapropiado: 'Contenido inapropiado',
  suplantacion: 'Suplantación',
  otro: 'Otro',
};

const ICON_BUTTON_CLASS =
  'inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/70 transition-colors duration-150 hover:text-ink active:opacity-60';
const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-ink transition-colors duration-150 hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-60';
const SHEET_CLASS =
  'fixed inset-x-0 bottom-0 z-[70] max-h-[90vh] overflow-y-auto rounded-t-xl bg-field p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-ink shadow-sheet sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-96 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl';
const SECONDARY_BUTTON_CLASS =
  'min-h-11 rounded-lg px-3 py-2 text-sm text-ink/70 transition-opacity duration-150 active:opacity-60';
const PRIMARY_BUTTON_CLASS =
  'min-h-11 rounded-lg border border-ink px-3 py-2 text-sm font-medium text-ink transition-opacity duration-150 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-60';

type Dialog = 'none' | 'menu' | 'report' | 'block';

interface UserSafetyActionsProps {
  readonly targetUserId: string;
  readonly targetName: string;
  readonly entryId?: string;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // respuesta sin JSON: se usa el mensaje genérico
  }
  return fallback;
}

function ErrorLine({ message }: { readonly message: string }): JSX.Element {
  return (
    <p role="alert" className="mb-3 flex items-center gap-2 text-meta font-medium text-ink">
      <CircleAlert size={MENU_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
      {message}
    </p>
  );
}

interface ReportSheetProps {
  readonly targetUserId: string;
  readonly targetName: string;
  readonly entryId?: string;
  readonly onClose: () => void;
}

function ReportSheet({ targetUserId, targetName, entryId, onClose }: ReportSheetProps): JSX.Element {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  useFocusTrap(sheetRef, { isActive: true, onClose });

  const submit = async (): Promise<void> => {
    if (!reason || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId, entryId, reason, details: details.trim() || undefined }),
      });
      if (!res.ok) {
        setError(await readError(res, 'No se pudo enviar la denuncia'));
        return;
      }
      setSent(true);
    } catch (err) {
      logger.error('Error sending report', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudo enviar la denuncia');
    } finally {
      setSending(false);
    }
  };

  return (
    <BodyPortal>
      <div className="modal-overlay !z-[60]" aria-hidden="true" onClick={onClose} />
      <div ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby="report-title" className={SHEET_CLASS}>
        <h2 id="report-title" className="mb-1 text-heading font-semibold">
          {entryId ? 'Denunciar whisper' : `Denunciar a ${targetName}`}
        </h2>
        {sent ? (
          <>
            <p role="status" className="mb-4 mt-3 flex items-center gap-2 text-sm text-ink">
              <Check size={MENU_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
              Gracias. Revisaremos tu denuncia.
            </p>
            <div className="flex justify-end">
              <button onClick={onClose} className={PRIMARY_BUTTON_CLASS}>Cerrar</button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 text-meta text-ink/70">{targetName} no sabrá que lo has denunciado.</p>
            <fieldset className="mb-3">
              <legend className="mb-1 text-sm font-medium">Motivo</legend>
              {REPORT_REASONS.map((value) => (
                <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-ink/10 text-sm last:border-b-0">
                  <input
                    type="radio"
                    name="report-reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                    className="h-4 w-4 accent-current"
                  />
                  {REASON_LABELS[value]}
                </label>
              ))}
            </fieldset>
            <label htmlFor="report-details" className="mb-1 block text-sm font-medium">
              Detalles (opcional)
            </label>
            <textarea
              id="report-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={MAX_REPORT_DETAILS_LENGTH}
              rows={3}
              className="mb-3 w-full resize-none rounded-lg border border-ink/20 bg-field p-3 text-base focus:border-ink focus:outline-none sm:text-sm"
            />
            {error && <ErrorLine message={error} />}
            <div className="flex justify-end gap-3">
              <button onClick={onClose} className={SECONDARY_BUTTON_CLASS}>Cancelar</button>
              <button onClick={submit} disabled={!reason || sending} className={PRIMARY_BUTTON_CLASS}>
                {sending ? 'Enviando…' : 'Enviar denuncia'}
              </button>
            </div>
          </>
        )}
      </div>
    </BodyPortal>
  );
}

interface BlockConfirmProps {
  readonly targetName: string;
  readonly loading: boolean;
  readonly error: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

function BlockConfirm({ targetName, loading, error, onCancel, onConfirm }: BlockConfirmProps): JSX.Element {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, { isActive: true, onClose: onCancel });

  return (
    <BodyPortal>
      <div className="modal-overlay !z-[60]" aria-hidden="true" onClick={onCancel} />
      <div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="block-title" className={SHEET_CLASS}>
        <h2 id="block-title" className="mb-2 text-heading font-semibold">¿Bloquear a {targetName}?</h2>
        <p className="mb-4 text-sm text-ink/70">
          No veréis los whispers del otro, no podréis escribiros y dejaréis de seguiros. No se le avisará.
        </p>
        {error && <ErrorLine message={error} />}
        <div className="flex justify-end gap-3">
          <button onClick={onCancel} className={SECONDARY_BUTTON_CLASS}>Cancelar</button>
          <button onClick={onConfirm} disabled={loading} className={PRIMARY_BUTTON_CLASS}>
            {loading ? 'Bloqueando…' : 'Bloquear'}
          </button>
        </div>
      </div>
    </BodyPortal>
  );
}

export default function UserSafetyActions(props: UserSafetyActionsProps): JSX.Element {
  const { targetUserId, targetName, entryId } = props;
  const [dialog, setDialog] = useState<Dialog>('none');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { blocked, markBlocked, markUnblocked } = useBlockedUsers();
  const isBlocked = blocked.has(targetUserId);

  const close = (): void => {
    setDialog('none');
    setError('');
  };

  const block = async (): Promise<void> => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId }),
      });
      if (!res.ok) {
        setError(await readError(res, 'No se pudo bloquear'));
        return;
      }
      setDialog('none');
      markBlocked(targetUserId);
    } catch (err) {
      logger.error('Error blocking user', { detail: err instanceof Error ? err.message : String(err) });
      setError('No se pudo bloquear');
    } finally {
      setLoading(false);
    }
  };

  const unblock = async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await fetch(`/api/blocks/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' });
      if (res.ok) markUnblocked(targetUserId);
      else logger.warn('Unblock failed', { status: res.status });
    } catch (err) {
      logger.error('Error unblocking user', { detail: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
      setDialog('none');
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setDialog(dialog === 'menu' ? 'none' : 'menu')}
        className={ICON_BUTTON_CLASS}
        aria-label="Más opciones"
        aria-haspopup="menu"
        aria-expanded={dialog === 'menu'}
        title="Más opciones"
      >
        <Ellipsis size={ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
      </button>

      {dialog === 'menu' && <div className="fixed inset-0 z-10" aria-hidden="true" onClick={close} />}

      {dialog === 'menu' && (
        <div
          role="menu"
          aria-label={`Opciones sobre ${targetName}`}
          className="absolute right-0 top-full z-20 mt-1 w-56 overflow-hidden rounded-lg border border-ink/10 bg-canvas"
        >
          <button role="menuitem" onClick={() => setDialog('report')} className={MENU_ITEM_CLASS}>
            <Flag size={MENU_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" /> Denunciar
          </button>
          {isBlocked ? (
            <button role="menuitem" onClick={unblock} disabled={loading} className={MENU_ITEM_CLASS}>
              <UserCheck size={MENU_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" /> Desbloquear
            </button>
          ) : (
            <button role="menuitem" onClick={() => setDialog('block')} className={MENU_ITEM_CLASS}>
              <Ban size={MENU_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
              <span className="truncate">Bloquear a {targetName}</span>
            </button>
          )}
        </div>
      )}

      {dialog === 'report' && (
        <ReportSheet targetUserId={targetUserId} targetName={targetName} entryId={entryId} onClose={close} />
      )}

      {dialog === 'block' && (
        <BlockConfirm targetName={targetName} loading={loading} error={error} onCancel={close} onConfirm={block} />
      )}
    </div>
  );
}
