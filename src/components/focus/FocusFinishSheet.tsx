'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import InitiativeSheet from '@/components/InitiativeSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';
import type { TownGrowth } from '@/lib/town';
import { growthDetail, growthHeadline, plaqueLabel } from '@/lib/build-targets';
import { FOCUS_NOTE_MAX_LENGTH_UI, formatMinutes } from '@/components/focus/focus-ui';
import type { FocusNoteSubmit } from '@/components/focus/useFocusSession';
import { fetchGrowth } from '@/components/town/town-api';
import PieceDrawing from '@/components/town/PieceDrawing';
import { DISTRICT_BY_KIND } from '@/lib/town';
import { FINAL_PIECE_PHASE, builtSentence, pieceName, pieceSizeForMinutes } from '@/lib/town-pieces';

interface FocusFinishSheetProps {
  readonly session: FocusSessionView;
  readonly capReached: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSubmit: (data: FocusNoteSubmit) => void;
  readonly onClose: () => void;
}

/** `undefined` mientras carga, `null` si no se pudo saber (se muestra igual lo que ha crecido). */
type GrowthState = TownGrowth | null | undefined;

function useGrowth(sessionId: string, counted: boolean): GrowthState {
  const [growth, setGrowth] = useState<GrowthState>(undefined);
  useEffect(() => {
    if (!counted) return;
    let active = true;
    void fetchGrowth(sessionId).then((res) => {
      if (active) setGrowth(res.ok && res.data ? res.data.growth : null);
    });
    return () => {
      active = false;
    };
  }, [sessionId, counted]);
  return growth;
}

function GrowthSummary({ session, growth }: { readonly session: FocusSessionView; readonly growth: GrowthState }): React.ReactElement {
  // Modo papel: el pueblo está oculto, así que solo se dice el tiempo.
  if (growth?.visible === false) {
    return <p className="text-base text-ink">{formatMinutes(session.validMinutes)} de foco.</p>;
  }
  const detail = growth ? growthDetail(growth) : null;
  const size = pieceSizeForMinutes(session.validMinutes);
  return (
    <div className="space-y-1" aria-live="polite">
      {growth !== undefined && (
        <PieceDrawing
          buildingId={DISTRICT_BY_KIND[session.kind].buildingId}
          size={size}
          phase={FINAL_PIECE_PHASE}
          label={pieceName(session.kind, size)}
          className="h-44"
        />
      )}
      <p className="text-base font-medium tabular-nums text-ink">{builtSentence(session.kind, session.validMinutes)}</p>
      <p className="text-sm tabular-nums text-ink">{growthHeadline(session.kind, session.validMinutes)}</p>
      {detail && <p className="text-sm text-ink">{detail}</p>}
      <Link href="/pueblo" className="inline-flex min-h-[44px] items-center text-sm font-medium text-ink underline underline-offset-4">
        Ver tu pueblo
      </Link>
    </div>
  );
}

/** Una sesión que no ha contado no deja placa: no se pide nota ni se ofrece publicar. */
function NotCountedSheet({ capReached, onClose }: { readonly capReached: boolean; readonly onClose: () => void }): React.ReactElement {
  return (
    <InitiativeSheet title="Sesión terminada" titleId="focus-finish-title" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-base text-ink">
          {capReached ? 'Has llegado al tope de hoy: esta sesión no suma.' : 'Menos de 1 minuto no suma.'}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-full bg-ink px-4 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60"
        >
          Cerrar
        </button>
      </div>
    </InitiativeSheet>
  );
}

export default function FocusFinishSheet({
  session,
  capReached,
  busy,
  error,
  onSubmit,
  onClose,
}: FocusFinishSheetProps): React.ReactElement {
  const [note, setNote] = useState('');
  const [publish, setPublish] = useState(false);
  const trimmed = note.trim();
  const counted = session.validMinutes > 0;
  const growth = useGrowth(session.id, counted);

  if (!counted) return <NotCountedSheet capReached={capReached} onClose={onClose} />;

  return (
    <InitiativeSheet title="Sesión terminada" titleId="focus-finish-title" onClose={onClose}>
      <div className="space-y-4">
        <GrowthSummary session={session} growth={growth} />
        {capReached && <p className="text-sm text-ink/70">Has llegado al tope de hoy; lo que pase de ahí no suma.</p>}

        <label className="block space-y-2">
          <span className="block text-sm text-ink/70">{plaqueLabel(session.kind)}</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={FOCUS_NOTE_MAX_LENGTH_UI}
            rows={3}
            placeholder="Una línea sobre lo que has hecho"
            className="w-full resize-none rounded-lg border border-ink/10 bg-field p-3 font-reading text-reading text-ink placeholder:text-ink/60"
          />
        </label>
        <p className="text-right text-meta tabular-nums text-ink/60">{note.length}/{FOCUS_NOTE_MAX_LENGTH_UI}</p>

        <label className="flex items-center gap-3 text-sm text-ink">
          <input
            type="checkbox"
            checked={publish}
            disabled={!trimmed}
            onChange={(e) => setPublish(e.target.checked)}
            className="h-4 w-4 accent-current"
          />
          Publicar como whisper privado
        </label>

        {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-ink/10 px-4 py-3 text-base text-ink transition-opacity duration-150 active:opacity-60"
          >
            Ahora no
          </button>
          <button
            type="button"
            disabled={busy || !trimmed}
            onClick={() => onSubmit({ note: trimmed, publish: publish && trimmed.length > 0 })}
            className="flex-1 rounded-full bg-ink px-4 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:opacity-40"
          >
            Guardar
          </button>
        </div>
      </div>
    </InitiativeSheet>
  );
}
