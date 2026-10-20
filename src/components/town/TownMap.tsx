'use client';

import { useId, useMemo, useState, type KeyboardEvent, type ReactElement } from 'react';
import {
  BUILDING_SLOTS,
  HABIT_DETAILS,
  MAILBOX_SPOT,
  ROAD_INDEX,
  TOWN_GRID_SIZE,
  TREE_SPOTS,
  type BuildingId,
  type GridPoint,
} from '@/data/town-buildings';
import type { SceneBuilding, TownScene } from '@/lib/town';
import { BUILDING_DRAWERS, drawEmptyPlot, drawFoundation, drawLockedPlot, drawScaffold, type DrawContext } from '@/components/town/buildings';
import { drawDetail, drawMailbox, drawTree } from '@/components/town/decor';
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
}

const N = TOWN_GRID_SIZE;
const SLAB_DEPTH = 10;
const VIEW_BOX = '-236 -44 472 290';
const ZOOMED_WIDTH = '175%';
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

function activate(event: KeyboardEvent<SVGGElement>, action: () => void): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
}

export default function TownMap({ scene, label, onSelect, onMailbox, fresh, arrange, zoomed }: TownMapProps): ReactElement {
  const hatchId = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [focused, setFocused] = useState<string | null>(null);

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

  const sorted = [...objects, ...mailbox, ...freeSlots, ...buildingObjects].sort((a, b) => a.depth - b.depth);

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={VIEW_BOX}
        role="group"
        aria-label={label}
        className="block h-auto text-ink"
        style={{ width: zoomed ? ZOOMED_WIDTH : '100%', maxWidth: zoomed ? 'none' : '100%' }}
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
