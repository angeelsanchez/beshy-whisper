'use client';

import type { ReactElement } from 'react';
import type { FocusSessionView } from '@/lib/focus-sessions';
import { DISTRICT_BY_KIND } from '@/lib/town';
import { liveGrowth, liveMinutes, nextSizeLine, pieceName, targetLine } from '@/lib/town-pieces';
import PieceDrawing from '@/components/town/PieceDrawing';
import { viewActiveMs } from '@/components/focus/focus-ui';

const MS_PER_MINUTE = 60_000;

interface FocusPieceGrowthProps {
  readonly session: FocusSessionView;
  readonly nowMs: number;
  /** Lo que queda del tope diario (si se sabe): la pieza no crece más allá. */
  readonly remainingTodayMinutes: number | null;
}

/**
 * La pieza de esta sesión creciendo mientras dura: cimientos, muros, tejado,
 * ventanas y puerta, detalles. A los 25 min hay una pieza mediana completa;
 * si la sesión sigue, crece a grande y enorme.
 */
export default function FocusPieceGrowth({ session, nowMs, remainingTodayMinutes }: FocusPieceGrowthProps): ReactElement {
  const activeMs = viewActiveMs(session, nowMs);
  const growth = liveGrowth(liveMinutes({ activeMs, plannedMinutes: session.plannedMinutes, remainingTodayMinutes }));
  const capped = remainingTodayMinutes !== null && Math.floor(activeMs / MS_PER_MINUTE) > remainingTodayMinutes;
  const name = pieceName(session.kind, growth.size);
  const planned = session.plannedMinutes;
  // Con el tiempo cumplido la pieza ya es la prometida: no se repite el objetivo.
  const hint = planned === null ? nextSizeLine(session.kind, growth) : growth.minutes < planned ? targetLine(session.kind, planned) : null;

  return (
    <figure className="space-y-2">
      <PieceDrawing
        buildingId={DISTRICT_BY_KIND[session.kind].buildingId}
        size={growth.size}
        phase={growth.phase}
        label={`${name} en obra: ${growth.phaseName.toLowerCase()}`}
      />
      <figcaption className="space-y-0.5">
        <p className="text-sm text-ink" aria-live="polite">
          {growth.phaseName} · {name}
        </p>
        {(capped || hint) && (
          <p className="text-meta tabular-nums text-ink/60">{capped ? 'Has llegado al tope de hoy: la pieza ya no crece más hoy.' : hint}</p>
        )}
      </figcaption>
    </figure>
  );
}
