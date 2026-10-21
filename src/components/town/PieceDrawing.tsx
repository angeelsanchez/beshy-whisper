'use client';

import { useId, useMemo, type CSSProperties, type ReactElement } from 'react';
import type { DistrictBuildingId, PieceSize } from '@/data/town-buildings';
import { drawPiece } from '@/components/town/pieces';
import { FINE, HatchPattern, Sketch, iso, toPoints } from '@/components/town/sketch';

/** Lado de la parcela (en casillas) del dibujo grande: bastante para que se vea crecer. */
const PLOT = 2;
const HALF = PLOT / 2;
/** Marco fijo (cabe una XL con bandera): la pieza crece dentro, el encuadre no se mueve. */
const VIEW_BOX = '-70 -158 140 200';
const FADE_STYLE: CSSProperties = { animationDuration: '300ms' };

interface PieceDrawingProps {
  readonly buildingId: DistrictBuildingId;
  readonly size: PieceSize;
  readonly phase: number;
  readonly scaffold?: boolean;
  readonly label: string;
  readonly className?: string;
}

/**
 * La pieza de una sesión en grande (foco en curso y hoja final). Cada cambio
 * de fase o tamaño redibuja con un único fundido de 300 ms (solo si el
 * sistema permite movimiento); nada se repite en bucle.
 */
export default function PieceDrawing({ buildingId, size, phase, scaffold = false, label, className = 'h-56 sm:h-64' }: PieceDrawingProps): ReactElement {
  const hatchId = `piece-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const nodes = useMemo(() => {
    const s = new Sketch(hatchId);
    drawPiece({ s, R: -HALF, C: -HALF, k: PLOT, detail: true }, { buildingId, size, phase, scaffold });
    return s.nodes;
  }, [hatchId, buildingId, size, phase, scaffold]);
  const plot = toPoints([iso(-HALF, -HALF), iso(-HALF, HALF), iso(HALF, HALF), iso(HALF, -HALF)]);

  return (
    <svg viewBox={VIEW_BOX} role="img" aria-label={label} className={`mx-auto block w-auto max-w-full text-ink ${className}`}>
      <defs>
        <HatchPattern id={hatchId} />
      </defs>
      <polygon points={plot} fill="none" stroke="currentColor" strokeWidth={FINE} strokeOpacity={0.35} strokeDasharray="3 3" />
      <g key={`${size}-${phase}-${scaffold ? 'a' : 'b'}`} className="motion-safe:animate-fade-in" style={FADE_STYLE} data-piece-size={size} data-piece-phase={phase}>
        {nodes}
      </g>
    </svg>
  );
}
