'use client';

import type { ReactElement } from 'react';
import InitiativeSheet from '@/components/InitiativeSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';
import { DISTRICT_BY_KIND } from '@/lib/town';
import { abandonedMinutes, pieceName, piecePhaseIndex, pieceSizeForMinutes, scaffoldSentence } from '@/lib/town-pieces';
import { PIECE_MIN_MINUTES } from '@/data/town-buildings';
import PieceDrawing from '@/components/town/PieceDrawing';
import { viewActiveMs } from '@/components/focus/focus-ui';

interface FocusAbandonedSheetProps {
  readonly session: FocusSessionView;
  /** Modo papel: el pueblo está oculto, así que no se dibuja el andamio. */
  readonly paperMode: boolean;
  readonly onClose: () => void;
}

function Message({ minutes, paperMode }: { readonly minutes: number; readonly paperMode: boolean }): ReactElement {
  if (paperMode) return <p className="text-base text-ink">Sesión abandonada: no suma, y no se pierde nada.</p>;
  if (minutes < PIECE_MIN_MINUTES) return <p className="text-base text-ink">Menos de un minuto: no queda andamio. No pasa nada.</p>;
  return <p className="text-base text-ink">{scaffoldSentence(minutes)}</p>;
}

/** Tras abandonar: queda un andamio del tamaño al que se llegó; nunca se destruye nada. */
export default function FocusAbandonedSheet({ session, paperMode, onClose }: FocusAbandonedSheetProps): ReactElement {
  const minutes = abandonedMinutes(viewActiveMs(session, Date.now()), session.plannedMinutes);
  const size = pieceSizeForMinutes(minutes);
  const drawn = !paperMode && minutes >= PIECE_MIN_MINUTES;

  return (
    <InitiativeSheet title="Obra en andamio" titleId="focus-abandoned-title" onClose={onClose}>
      <div className="space-y-4">
        {drawn && (
          <PieceDrawing
            buildingId={DISTRICT_BY_KIND[session.kind].buildingId}
            size={size}
            phase={piecePhaseIndex(minutes)}
            scaffold
            label={`Andamio de ${pieceName(session.kind, size)}`}
            className="h-44"
          />
        )}
        <Message minutes={minutes} paperMode={paperMode} />
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-full bg-ink px-4 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60"
        >
          Vale
        </button>
      </div>
    </InitiativeSheet>
  );
}
