'use client';

import { useEffect, useState, type ReactElement } from 'react';
import InitiativeSheet from '@/components/InitiativeSheet';
import PieceDrawing from '@/components/town/PieceDrawing';
import { formatMinutes } from '@/components/focus/focus-ui';
import { DISTRICT_BY_KIND } from '@/lib/town';
import { pieceLabel, storedPiecePhase, type TownPiece } from '@/lib/town-pieces';
import { fetchPlaques, formatTownDate } from '@/components/town/town-api';

interface TownPieceSheetProps {
  readonly piece: TownPiece;
  readonly onClose: () => void;
}

/** `undefined` mientras carga; `null` si no se encuentra o falla. */
type NoteState = string | null | undefined;

function usePlaqueNote(piece: TownPiece): NoteState {
  const [note, setNote] = useState<NoteState>(undefined);
  useEffect(() => {
    let active = true;
    void fetchPlaques(piece.kind).then((res) => {
      if (active) setNote(res.ok && res.data ? res.data.plaques.find((p) => p.id === piece.id)?.note ?? null : null);
    });
    return () => {
      active = false;
    };
  }, [piece.id, piece.kind]);
  return note;
}

/** Placa de una pieza del propio pueblo: qué se hizo en esa sesión. */
export default function TownPieceSheet({ piece, onClose }: TownPieceSheetProps): ReactElement {
  const note = usePlaqueNote(piece);
  const title = pieceLabel(piece);
  const meta = [formatTownDate(piece.date), piece.minutes === undefined ? null : formatMinutes(piece.minutes)].filter(Boolean).join(' · ');

  return (
    <InitiativeSheet title={title} titleId="town-piece-title" onClose={onClose}>
      <div className="space-y-3">
        <PieceDrawing
          buildingId={DISTRICT_BY_KIND[piece.kind].buildingId}
          size={piece.size}
          phase={storedPiecePhase(piece)}
          scaffold={piece.status === 'abandoned'}
          label={title}
          className="h-40"
        />
        <p className="text-meta tabular-nums text-ink/60">{meta}</p>
        {note === undefined && <p className="text-meta text-ink/60">Cargando placa...</p>}
        {note === null && <p className="text-sm text-ink/70">No se ha podido leer la placa.</p>}
        {note && <p className="font-reading text-reading text-ink">{note}</p>}
      </div>
    </InitiativeSheet>
  );
}
