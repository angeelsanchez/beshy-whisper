'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import {
  BUILDING_SLOTS,
  HABIT_DETAILS,
  PIECE_SUBDIVISIONS,
  MAILBOX_SPOT,
  ROAD_INDEX,
  TOWN_GRID_SIZE,
  TREE_SPOTS,
  type BuildingId,
  type GridPoint,
} from '@/data/town-buildings';
import { DISTRICT_BY_KIND, type SceneBuilding, type TownScene } from '@/lib/town';
import { manzanaHouses, pieceLabel, piecePlots, placePieces, storedPiecePhase, type DistrictPieces, type TownPiece } from '@/lib/town-pieces';
import { BUILDING_DRAWERS, drawEmptyPlot, drawFoundation, drawLockedPlot, drawScaffold, type DrawContext } from '@/components/town/buildings';
import { drawDetail, drawMailbox, drawTree } from '@/components/town/decor';
import { drawManzana, drawPiece } from '@/components/town/pieces';
import { formatTownDate } from '@/components/town/town-api';
import { FINE, HatchPattern, Sketch, iso, toPoints, toneFill } from '@/components/town/sketch';

export interface TownArrangeMode {
  readonly selected: BuildingId | null;
  readonly onSlot: (slot: number) => void;
}

interface TownMapProps {
  readonly scene: TownScene;
  readonly label: string;
  readonly onSelect?: (id: BuildingId) => void;
  readonly onMailbox?: () => void;
  readonly fresh?: ReadonlySet<BuildingId>;
  readonly arrange?: TownArrangeMode | null;
  readonly zoomed?: boolean;
  /** Piezas por barrio (una por sesión). Las de barrios bloqueados no se dibujan. */
  readonly pieces?: readonly DistrictPieces[];
  /** Solo el dueño: tocar una pieza con placa la abre. */
  readonly onPiece?: (piece: TownPiece) => void;
}

const N = TOWN_GRID_SIZE;
const SLAB_DEPTH = 10;
const VIEW_BOX = '-236 -44 472 290';
/**
 * Ancho del dibujo. En móvil, por defecto, el pueblo (edificios ±160 y casi todos los árboles,
 * ±192 de los 472 del viewBox) llena el ancho de la tarjeta: el SVG mide 472/384 ≈ 123 % y se
 * centra; las puntas del suelo quedan a un desliz. Desde `sm` cabe entero. Acercar sigue al 175 %.
 * Clases literales para que Tailwind las genere. La tarjeta tiene `p-3`: el dibujo sangra hasta
 * su borde en móvil (`-mx-3`).
 */
const FIT_WIDTH_CLASS = 'w-[123%] max-w-none sm:w-full sm:max-w-full';
const ZOOMED_WIDTH_CLASS = 'w-[175%] max-w-none';
const SCROLLER_CLASS = '-mx-3 overflow-x-auto sm:mx-0';
const PIECE_CELL = 1 / PIECE_SUBDIVISIONS;
/** La manzana ocupa algo más que una parcela: son varias casas juntas. */
const MANZANA_SCALE = 1.4;
const TUFT_OFFSETS: readonly (readonly [number, number])[] = [[0.3, 0.68], [0.72, 0.32]];

function isRoad(r: number, c: number): boolean {
  return r === ROAD_INDEX || c === ROAD_INDEX;
}

const SLOT_KEYS = new Set(BUILDING_SLOTS.map((p) => `${p.r},${p.c}`));

function tileDiamond(p: GridPoint, inset = 0): string {
  return toPoints([iso(p.r + inset, p.c + inset), iso(p.r + inset, p.c + 1 - inset), iso(p.r + 1 - inset, p.c + 1 - inset), iso(p.r + 1 - inset, p.c + inset)]);
}

function Ground({ hatchId }: { readonly hatchId: string }): ReactElement {
  const nodes = useMemo(() => {
    const s = new Sketch(hatchId);
    s.poly([iso(N, 0), iso(N, N), iso(N, N, -SLAB_DEPTH), iso(N, 0, -SLAB_DEPTH)], 'light');
    s.poly([iso(0, N), iso(N, N), iso(N, N, -SLAB_DEPTH), iso(0, N, -SLAB_DEPTH)], 'mid', { hatch: true });
    s.poly([iso(0, 0), iso(0, N), iso(N, N), iso(N, 0)], 'paper', { width: 1.4 });
    const lo = ROAD_INDEX;
    const hi = ROAD_INDEX + 1;
    s.poly([iso(lo, 0), iso(lo, N), iso(hi, N), iso(hi, 0)], 'road', { width: 0 });
    s.poly([iso(0, lo), iso(0, hi), iso(N, hi), iso(N, lo)], 'road', { width: 0 });
    for (const [a, b] of [[0, lo], [hi, N]] as const) {
      for (const edge of [lo, hi]) {
        s.line(iso(edge, a), iso(edge, b), { width: FINE });
        s.line(iso(a, edge), iso(b, edge), { width: FINE });
      }
    }
    for (let i = 0.5; i < N; i += 1) {
      if (Math.abs(i - (lo + 0.5)) < 1) continue;
      s.line(iso(lo + 0.5, i - 0.12), iso(lo + 0.5, i + 0.12), { faint: true, width: FINE });
      s.line(iso(i - 0.12, lo + 0.5), iso(i + 0.12, lo + 0.5), { faint: true, width: FINE });
    }
    for (let r = 0; r < N; r += 1) {
      for (let c = 0; c < N; c += 1) {
        if (isRoad(r, c) || SLOT_KEYS.has(`${r},${c}`)) continue;
        const [du, dv] = TUFT_OFFSETS[(r + c) % TUFT_OFFSETS.length];
        const p = iso(r + du, c + dv);
        s.path(`M${p.x - 2},${p.y} l1,-2.5 M${p.x},${p.y} l0,-3 M${p.x + 2},${p.y} l-1,-2.5`, 'none', { faint: true, width: FINE });
      }
    }
    return s.nodes;
  }, [hatchId]);
  return <g aria-hidden="true">{nodes}</g>;
}

interface PlacedObject {
  readonly key: string;
  readonly depth: number;
  readonly element: ReactElement;
}

function drawBuilding(b: SceneBuilding, hatchId: string, highlight: boolean): ReactElement[] {
  const slot = BUILDING_SLOTS[b.slot];
  const s = new Sketch(hatchId);
  const ctx: DrawContext = { s, R: slot.r, C: slot.c, progress: b.progress };
  if (b.state === 'built') BUILDING_DRAWERS[b.id](ctx, b.level);
  else if (b.state === 'foundation') drawFoundation(ctx);
  else if (b.state === 'locked') drawLockedPlot(ctx);
  else drawEmptyPlot(ctx);
  if (b.scaffolding) drawScaffold(ctx, b.level);
  const hit = <polygon key="hit" points={tileDiamond(slot)} fill="transparent" stroke="none" />;
  const ring = highlight ? (
    <polygon key="ring" points={tileDiamond(slot, 0.04)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
  ) : null;
  return [hit, ...(ring ? [ring] : []), ...s.nodes];
}

/** `biblioteca:1,escuela:2,…` → colocación (clave estable para memorizar las parcelas). */
function layoutFromKey(key: string): Record<BuildingId, number> {
  return Object.fromEntries(key.split(',').map((pair) => {
    const [id, slot] = pair.split(':');
    return [id, Number(slot)];
  })) as Record<BuildingId, number>;
}

interface PieceObjectsInput {
  readonly pieces: readonly DistrictPieces[];
  readonly layout: Readonly<Record<BuildingId, number>>;
  readonly hatchId: string;
}

function cellContext(s: Sketch, plot: GridPoint, k: number): { s: Sketch; R: number; C: number; k: number; detail: boolean } {
  return { s, R: plot.r - k / 2, C: plot.c - k / 2, k, detail: false };
}

interface PieceObject {
  readonly key: string;
  readonly depth: number;
  readonly nodes: readonly ReactElement[];
  readonly piece: TownPiece | null;
  readonly plot: GridPoint;
}

/** Piezas sueltas y manzanas de cada barrio visible, listas para ordenar por profundidad. */
function pieceObjects({ pieces, layout, hatchId }: PieceObjectsInput): PieceObject[] {
  const plots = piecePlots(layout);
  return pieces.flatMap((district): PieceObject[] => {
    if (district.lock) return [];
    const buildingId = DISTRICT_BY_KIND[district.kind].buildingId;
    const { placed, overflow } = placePieces(district.pieces, plots[buildingId]);
    const list = placed.map(({ piece, plot }): PieceObject => {
      const s = new Sketch(hatchId, FINE);
      drawPiece(cellContext(s, plot, PIECE_CELL), { buildingId, size: piece.size, phase: storedPiecePhase(piece), scaffold: piece.status === 'abandoned' });
      return { key: `p-${piece.id}`, depth: plot.r + plot.c, nodes: s.nodes, piece, plot };
    });
    const houses = manzanaHouses(district.older + overflow);
    const block = plots[buildingId][0];
    if (houses > 0 && block) {
      const s = new Sketch(hatchId, FINE);
      drawManzana(cellContext(s, block, PIECE_CELL * MANZANA_SCALE), houses);
      list.push({ key: `m-${district.kind}`, depth: block.r + block.c, nodes: s.nodes, piece: null, plot: block });
    }
    return list;
  });
}

function pieceDiamond(plot: GridPoint): string {
  const h = PIECE_CELL / 2;
  return toPoints([iso(plot.r - h, plot.c - h), iso(plot.r - h, plot.c + h), iso(plot.r + h, plot.c + h), iso(plot.r + h, plot.c - h)]);
}

function activate(event: KeyboardEvent<SVGGElement>, action: () => void): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
}

export default function TownMap({ scene, label, onSelect, onMailbox, fresh, arrange, zoomed, pieces, onPiece }: TownMapProps): ReactElement {
  const hatchId = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [focused, setFocused] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
  }, [zoomed]);

  const objects = useMemo<PlacedObject[]>(() => {
    const list: PlacedObject[] = [];
    for (const tree of scene.trees) {
      const spot = TREE_SPOTS[tree.spot];
      const s = new Sketch(hatchId);
      drawTree(s, iso(spot.r, spot.c), tree.stage);
      list.push({ key: `tree-${tree.spot}`, depth: spot.r + spot.c, element: <g key={`tree-${tree.spot}`}>{s.nodes}</g> });
    }
    for (const detail of scene.details) {
      const def = HABIT_DETAILS.find((d) => d.id === detail.id);
      if (!def) continue;
      const s = new Sketch(hatchId);
      drawDetail(s, def.kind, def.spot);
      list.push({ key: detail.id, depth: def.spot.r + def.spot.c, element: <g key={detail.id}>{s.nodes}</g> });
    }
    return list;
  }, [scene.trees, scene.details, hatchId]);

  const layoutKey = scene.buildings.map((b) => `${b.id}:${b.slot}`).join(',');
  const layout = useMemo(() => layoutFromKey(layoutKey), [layoutKey]);
  const drawnPieces = useMemo(() => (pieces ? pieceObjects({ pieces, layout, hatchId }) : []), [pieces, layout, hatchId]);
  const pieceElements: PlacedObject[] = drawnPieces.map((o) => {
    const piece = o.piece;
    if (!piece?.hasNote || !onPiece) {
      return { key: o.key, depth: o.depth, element: <g key={o.key} aria-hidden="true">{o.nodes}</g> };
    }
    const action = (): void => onPiece(piece);
    return {
      key: o.key,
      depth: o.depth,
      element: (
        <g
          key={o.key}
          data-piece={piece.id}
          role="button"
          tabIndex={0}
          aria-label={`${pieceLabel(piece)}, ${formatTownDate(piece.date)}: ver placa`}
          onClick={action}
          onKeyDown={(e) => activate(e, action)}
          onFocus={() => setFocused(o.key)}
          onBlur={() => setFocused(null)}
          className="cursor-pointer outline-none"
        >
          <polygon points={pieceDiamond(o.plot)} fill="transparent" stroke={focused === o.key ? 'currentColor' : 'none'} strokeWidth={1.5} />
          {o.nodes}
        </g>
      ),
    };
  });

  const selected = arrange?.selected ?? null;
  const buildingObjects: PlacedObject[] = scene.buildings.map((b) => {
    const slot = BUILDING_SLOTS[b.slot];
    const key = `b-${b.id}`;
    const action = (): void => {
      if (arrange) arrange.onSlot(b.slot);
      else onSelect?.(b.id);
    };
    const highlight = focused === key || selected === b.id;
    const interactive = Boolean(arrange || onSelect);
    return {
      key,
      depth: slot.r + slot.c + 1,
      element: (
        <g
          key={key}
          data-building={b.id}
          role={interactive ? 'button' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={arrange && selected === b.id ? `${b.label} (seleccionado)` : b.label}
          aria-pressed={arrange ? selected === b.id : undefined}
          onClick={interactive ? action : undefined}
          onKeyDown={interactive ? (e) => activate(e, action) : undefined}
          onFocus={() => setFocused(key)}
          onBlur={() => setFocused(null)}
          className={`outline-none ${interactive ? 'cursor-pointer' : ''} ${fresh?.has(b.id) ? 'motion-safe:animate-fade-in' : ''}`}
        >
          {drawBuilding(b, hatchId, highlight)}
        </g>
      ),
    };
  });

  const usedSlots = new Set(scene.buildings.map((b) => b.slot));
  const freeSlots: PlacedObject[] = arrange
    ? BUILDING_SLOTS.map((slot, index) => ({ slot, index }))
        .filter(({ index }) => !usedSlots.has(index))
        .map(({ slot, index }) => {
          const key = `slot-${index}`;
          const centre = iso(slot.r + 0.5, slot.c + 0.5);
          return {
            key,
            depth: slot.r + slot.c + 1,
            element: (
              <g
                key={key}
                role="button"
                tabIndex={0}
                aria-label={`Parcela libre ${index + 1}`}
                onClick={() => arrange.onSlot(index)}
                onKeyDown={(e) => activate(e, () => arrange.onSlot(index))}
                onFocus={() => setFocused(key)}
                onBlur={() => setFocused(null)}
                className="cursor-pointer outline-none"
              >
                <polygon points={tileDiamond(slot, 0.1)} fill={toneFill('top')} stroke="currentColor" strokeWidth={focused === key ? 2 : FINE} strokeOpacity={0.6} />
                <path d={`M${centre.x - 4},${centre.y} h8 M${centre.x},${centre.y - 4} v8`} stroke="currentColor" strokeWidth={FINE} />
              </g>
            ),
          };
        })
    : [];

  const mailbox: PlacedObject[] = (() => {
    const s = new Sketch(hatchId);
    drawMailbox(s, MAILBOX_SPOT.r, MAILBOX_SPOT.c);
    const key = 'mailbox';
    const base = iso(MAILBOX_SPOT.r, MAILBOX_SPOT.c);
    return [
      {
        key,
        depth: MAILBOX_SPOT.r + MAILBOX_SPOT.c,
        element: onMailbox ? (
          <g
            key={key}
            role="button"
            tabIndex={0}
            aria-label="Buzón: notas de tus visitas"
            onClick={onMailbox}
            onKeyDown={(e) => activate(e, onMailbox)}
            onFocus={() => setFocused(key)}
            onBlur={() => setFocused(null)}
            className="cursor-pointer outline-none"
          >
            <ellipse cx={base.x} cy={base.y - 6} rx={9} ry={12} fill="transparent" stroke={focused === key ? 'currentColor' : 'none'} strokeWidth={1.5} />
            {s.nodes}
          </g>
        ) : (
          <g key={key} aria-hidden="true">{s.nodes}</g>
        ),
      },
    ];
  })();

  const sorted = [...objects, ...pieceElements, ...mailbox, ...freeSlots, ...buildingObjects].sort((a, b) => a.depth - b.depth);

  return (
    <div ref={scrollerRef} className={SCROLLER_CLASS} data-testid="town-map-scroller">
      <svg
        viewBox={VIEW_BOX}
        role="group"
        aria-label={label}
        className={`block h-auto text-ink ${zoomed ? ZOOMED_WIDTH_CLASS : FIT_WIDTH_CLASS}`}
      >
        <defs>
          <HatchPattern id={hatchId} />
        </defs>
        <Ground hatchId={hatchId} />
        {sorted.map((o) => o.element)}
      </svg>
    </div>
  );
}
