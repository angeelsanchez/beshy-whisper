import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DISTRICT_BUILDING_IDS, PIECE_PHASES, PIECE_SIZES, type DistrictBuildingId, type PieceSize } from '@/data/town-buildings';
import { drawManzana, drawPiece } from '@/components/town/pieces';
import { Sketch } from '@/components/town/sketch';
import PieceDrawing from '@/components/town/PieceDrawing';

interface Draw {
  readonly buildingId: DistrictBuildingId;
  readonly size: PieceSize;
  readonly phase: number;
  readonly scaffold?: boolean;
  readonly detail?: boolean;
}

function ink({ buildingId, size, phase, scaffold = false, detail = true }: Draw): number {
  const s = new Sketch('h');
  drawPiece({ s, R: 0, C: 0, k: 1, detail }, { buildingId, size, phase, scaffold });
  return s.nodes.length;
}

const FINAL = PIECE_PHASES.length - 1;

describe('piece drawings', () => {
  it('draws every district piece at every size and phase, with more ink as it is built', () => {
    for (const buildingId of DISTRICT_BUILDING_IDS) {
      for (const size of PIECE_SIZES) {
        const counts = PIECE_PHASES.map((_, phase) => ink({ buildingId, size, phase }));
        expect(counts[0]).toBeGreaterThan(0);
        // Cimientos lleva estacas; desde los muros, cada fase añade tinta.
        for (let phase = 2; phase < counts.length; phase += 1) expect(counts[phase]).toBeGreaterThan(counts[phase - 1]);
        expect(ink({ buildingId, size, phase: FINAL, detail: false })).toBeLessThanOrEqual(counts[FINAL]);
      }
    }
  });

  it('keeps the same type but adds detail as the piece gets bigger', () => {
    for (const buildingId of DISTRICT_BUILDING_IDS) {
      expect(ink({ buildingId, size: 'XL', phase: FINAL })).toBeGreaterThan(ink({ buildingId, size: 'XS', phase: FINAL }));
    }
  });

  it('wraps abandoned pieces in scaffolding', () => {
    for (const buildingId of DISTRICT_BUILDING_IDS) {
      expect(ink({ buildingId, size: 'S', phase: 2, scaffold: true })).toBeGreaterThan(ink({ buildingId, size: 'S', phase: 2 }));
    }
  });

  it('draws a manzana with one house per tier step', () => {
    const count = (houses: number): number => {
      const s = new Sketch('h');
      drawManzana({ s, R: 0, C: 0, k: 1, detail: false }, houses);
      return s.nodes.length;
    };
    expect(count(0)).toBe(0);
    expect(count(5)).toBeGreaterThan(count(3));
    expect(count(3)).toBeGreaterThan(count(2));
  });
});

describe('PieceDrawing', () => {
  it('renders a labelled drawing that redraws with a single 300 ms fade on each change', () => {
    const { container, rerender } = render(<PieceDrawing buildingId="biblioteca" size="XS" phase={1} label="Casa de lectura diminuta en obra" />);
    expect(screen.getByRole('img', { name: 'Casa de lectura diminuta en obra' })).toBeDefined();
    const first = container.querySelector('[data-piece-phase]');
    expect(first?.getAttribute('class')).toBe('motion-safe:animate-fade-in');
    expect((first as SVGGElement).style.animationDuration).toBe('300ms');
    rerender(<PieceDrawing buildingId="biblioteca" size="XS" phase={1} label="Casa de lectura diminuta en obra" />);
    expect(container.querySelector('[data-piece-phase]')).toBe(first);
    rerender(<PieceDrawing buildingId="biblioteca" size="XS" phase={2} label="x" />);
    const second = container.querySelector('[data-piece-phase]');
    expect(second).not.toBe(first);
    expect(second?.getAttribute('data-piece-phase')).toBe('2');
    rerender(<PieceDrawing buildingId="biblioteca" size="XS" phase={2} scaffold label="x" className="h-10" />);
    expect(container.querySelector('[data-piece-phase]')).not.toBe(second);
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('h-10');
  });
});
