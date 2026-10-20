import type { HabitDetailKind } from '@/data/town-buildings';
import { FINE, iso, type Pt, type Sketch } from '@/components/town/sketch';

/** Detalles pequeños del pueblo: árboles (sapos), farolas, huertos, fuentes… (hábitos). */

const TREE_STAGE_SMALL = 1;
const TREE_STAGE_TREE = 2;

function circle(s: Sketch, center: Pt, radius: number, hatch = false): void {
  s.ellipse(center, radius, radius, 'paper');
  if (hatch) {
    const d = `M${center.x + radius * 0.2},${center.y + radius * 0.75} A${radius},${radius} 0 0 0 ${center.x + radius * 0.8},${center.y - radius * 0.1}`;
    s.path(d, 'none', { faint: true, width: FINE });
  }
}

export function drawTree(s: Sketch, base: Pt, stage: number): void {
  if (stage <= TREE_STAGE_SMALL) {
    s.ellipse({ x: base.x + 1, y: base.y + 1 }, 4, 2, 'shadow');
    s.line(base, { x: base.x, y: base.y - 5 });
    circle(s, { x: base.x, y: base.y - 8 }, 3.5);
    return;
  }
  if (stage === TREE_STAGE_TREE) {
    s.ellipse({ x: base.x + 2, y: base.y + 1.5 }, 7, 3, 'shadow');
    s.line(base, { x: base.x, y: base.y - 8 }, { width: 1.2 });
    circle(s, { x: base.x - 2, y: base.y - 12 }, 5.5);
    circle(s, { x: base.x + 2.5, y: base.y - 10 }, 5, true);
    circle(s, { x: base.x, y: base.y - 16 }, 4.5);
    return;
  }
  s.ellipse({ x: base.x + 3, y: base.y + 2 }, 11, 4.5, 'shadow');
  circle(s, { x: base.x - 7, y: base.y - 1.5 }, 3);
  s.line(base, { x: base.x, y: base.y - 9 }, { width: 1.5 });
  circle(s, { x: base.x - 3.5, y: base.y - 13 }, 6.5);
  circle(s, { x: base.x + 3.5, y: base.y - 12 }, 6, true);
  circle(s, { x: base.x, y: base.y - 19 }, 5.5);
  circle(s, { x: base.x + 7, y: base.y + 0.5 }, 3, true);
  for (const dx of [-4, -1, 2]) s.ellipse({ x: base.x + dx, y: base.y + 3 }, 0.8, 0.8, 'ink', { width: FINE });
}

export function drawLamp(s: Sketch, base: Pt): void {
  s.ellipse({ x: base.x, y: base.y }, 2, 1, 'shadow');
  s.line(base, { x: base.x, y: base.y - 17 }, { width: 1 });
  s.line({ x: base.x, y: base.y - 17 }, { x: base.x + 2.5, y: base.y - 17 });
  s.poly(
    [
      { x: base.x + 1.2, y: base.y - 17 },
      { x: base.x + 3.8, y: base.y - 17 },
      { x: base.x + 3.2, y: base.y - 13.5 },
      { x: base.x + 1.8, y: base.y - 13.5 },
    ],
    'dark',
    { width: FINE },
  );
}

export function drawBench(s: Sketch, r: number, c: number, axis: 'r' | 'c'): void {
  const half = 0.12;
  const depth = 0.04;
  const [r0, r1, c0, c1] = axis === 'c' ? [r - depth, r + depth, c - half, c + half] : [r - half, r + half, c - depth, c + depth];
  for (const [lr, lc] of [[r1, c0], [r1, c1], [r0, c1]] as const) s.line(iso(lr, lc, 0), iso(lr, lc, 2.5));
  s.box({ r: r0, c: c0, dr: r1 - r0, dc: c1 - c0, h: 1, z: 2.5 });
  const back = axis === 'c' ? [iso(r0, c0, 3.5), iso(r0, c1, 3.5), iso(r0, c1, 6), iso(r0, c0, 6)] : [iso(r0, c0, 3.5), iso(r1, c0, 3.5), iso(r1, c0, 6), iso(r0, c0, 6)];
  s.poly(back, 'light', { width: FINE });
}

export function drawHuerto(s: Sketch, r: number, c: number): void {
  const h = 0.28;
  s.poly([iso(r - h, c - h), iso(r - h, c + h), iso(r + h, c + h), iso(r + h, c - h)], 'shadow', { width: FINE });
  const rows = 4;
  for (let i = 1; i < rows; i += 1) {
    const rr = r - h + (i * 2 * h) / rows;
    s.line(iso(rr, c - h + 0.03, 0), iso(rr, c + h - 0.03, 0), { faint: true });
    for (const f of [0.25, 0.5, 0.75]) {
      const p = iso(rr, c - h + f * 2 * h, 0);
      s.path(`M${p.x - 1.2},${p.y - 2} L${p.x},${p.y} L${p.x + 1.2},${p.y - 2}`, 'none', { width: FINE });
    }
  }
  s.line(iso(r - h, c + h + 0.04, 0), iso(r + h, c + h + 0.04, 0), { faint: true });
}

export function drawFuente(s: Sketch, base: Pt): void {
  s.cylinder(base, 9, 3);
  s.ellipse({ x: base.x, y: base.y - 3 }, 7, 3.5, 'mid');
  s.line({ x: base.x, y: base.y - 3 }, { x: base.x, y: base.y - 11 }, { width: 1.2 });
  s.ellipse({ x: base.x, y: base.y - 11 }, 3.5, 1.6, 'top', { width: FINE });
  for (const dx of [-1, 1]) {
    s.path(`M${base.x + dx * 2},${base.y - 12} Q${base.x + dx * 6},${base.y - 15} ${base.x + dx * 6.5},${base.y - 4}`, 'none', { faint: true, width: FINE });
  }
}

export function drawPozo(s: Sketch, base: Pt): void {
  s.cylinder(base, 5, 5);
  s.line({ x: base.x - 4, y: base.y - 5 }, { x: base.x - 4, y: base.y - 14 });
  s.line({ x: base.x + 4, y: base.y - 5 }, { x: base.x + 4, y: base.y - 14 });
  s.poly(
    [
      { x: base.x - 6.5, y: base.y - 13 },
      { x: base.x, y: base.y - 18 },
      { x: base.x + 6.5, y: base.y - 13 },
    ],
    'mid',
    { hatch: true, width: FINE },
  );
  s.line({ x: base.x, y: base.y - 13.5 }, { x: base.x, y: base.y - 8 }, { faint: true });
  s.poly(
    [
      { x: base.x - 1.3, y: base.y - 8 },
      { x: base.x + 1.3, y: base.y - 8 },
      { x: base.x + 1, y: base.y - 6 },
      { x: base.x - 1, y: base.y - 6 },
    ],
    'dark',
    { width: FINE },
  );
}

export function drawColmena(s: Sketch, r: number, c: number): void {
  for (const [dr, dc] of [[-0.12, 0], [0.1, -0.08], [0.06, 0.16]] as const) {
    const b = { r: r + dr - 0.05, c: c + dc - 0.05, dr: 0.1, dc: 0.1, h: 4 };
    s.box(b);
    s.box({ ...b, z: 4, h: 3 });
    s.box({ r: b.r - 0.01, c: b.c - 0.01, dr: 0.12, dc: 0.12, h: 0.8, z: 7 }, 'mid');
  }
}

export function drawMailbox(s: Sketch, r: number, c: number): void {
  s.line(iso(r, c, 0), iso(r, c, 9), { width: 1 });
  const b = { r: r - 0.05, c: c - 0.08, dr: 0.1, dc: 0.16, h: 4, z: 9 };
  s.box(b, 'mid');
  s.window(b, 'left', { t0: 0.3, t1: 0.7, z0: 11, z1: 12 }, true);
  const flagBase = iso(r - 0.05, c + 0.08, 12);
  s.line(flagBase, { x: flagBase.x, y: flagBase.y - 4 });
  s.poly([{ x: flagBase.x, y: flagBase.y - 4 }, { x: flagBase.x + 3, y: flagBase.y - 3.2 }, { x: flagBase.x, y: flagBase.y - 2.4 }], 'dark', { width: FINE });
}

export function drawDetail(s: Sketch, kind: HabitDetailKind, spot: { readonly r: number; readonly c: number }): void {
  const base = iso(spot.r, spot.c);
  switch (kind) {
    case 'banco':
      drawBench(s, spot.r, spot.c, 'c');
      return;
    case 'farola':
      drawLamp(s, base);
      return;
    case 'huerto':
      drawHuerto(s, spot.r, spot.c);
      return;
    case 'fuente':
      drawFuente(s, base);
      return;
    case 'pozo':
      drawPozo(s, base);
      return;
    case 'colmena':
      drawColmena(s, spot.r, spot.c);
  }
}
