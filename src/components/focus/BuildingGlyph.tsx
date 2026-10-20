'use client';

import { useId, useMemo, type ReactElement } from 'react';
import type { DistrictBuildingId } from '@/data/town-buildings';
import { BUILDING_DRAWERS } from '@/components/town/buildings';
import { HatchPattern, Sketch } from '@/components/town/sketch';

/** Nivel con la silueta más reconocible de cada edificio (es un icono, no el progreso). */
const GLYPH_LEVEL = 2;
const GLYPH_VIEW_BOX = '-31 -22 62 54';

interface BuildingGlyphProps {
  readonly buildingId: DistrictBuildingId;
  readonly className?: string;
}

/** Miniatura a tinta del edificio, con las mismas primitivas que el pueblo. */
export default function BuildingGlyph({ buildingId, className = 'h-10 w-12' }: BuildingGlyphProps): ReactElement {
  const hatchId = `glyph-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const nodes = useMemo(() => {
    const s = new Sketch(hatchId);
    BUILDING_DRAWERS[buildingId]({ s, R: 0, C: 0, progress: 0 }, GLYPH_LEVEL);
    return s.nodes;
  }, [buildingId, hatchId]);

  return (
    <svg viewBox={GLYPH_VIEW_BOX} aria-hidden="true" focusable="false" className={`shrink-0 text-ink ${className}`}>
      <defs>
        <HatchPattern id={hatchId} />
      </defs>
      {nodes}
    </svg>
  );
}
