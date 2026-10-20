import type { BuildingId } from '@/data/town-buildings';
import { drawBench, drawLamp, drawTree } from '@/components/town/decor';
import { FINE, iso, type BoxSpec, type Face, type Pt, type Sketch } from '@/components/town/sketch';

/**
 * Edificios a tinta, nivel a nivel. Cada nivel añade piezas visibles (plantas,
 * torres, ventanas, jardines) sobre el anterior. Determinista: mismo nivel y
 * progreso → mismo dibujo. `progress` (0–1) enciende ventanas poco a poco.
 */

export interface DrawContext {
  readonly s: Sketch;
  /** Esquina trasera de la parcela en la cuadrícula. */
  readonly R: number;
  readonly C: number;
  readonly progress: number;
}

type Drawer = (ctx: DrawContext, level: number) => void;

const GOLDEN = 0.618034;
const FLAG_HEIGHT = 9;

/** Enciende ventanas repartidas (proporción áurea) según el progreso: sin azar. */
function litCounter(progress: number): () => boolean {
  let i = 0;
  return () => {
    i += 1;
    return (i * GOLDEN) % 1 < progress;
  };
}

function box(ctx: DrawContext, u0: number, v0: number, u1: number, v1: number, h: number, z = 0): BoxSpec {
  return { r: ctx.R + u0, c: ctx.C + v0, dr: u1 - u0, dc: v1 - v0, h, z };
}

function at(ctx: DrawContext, u: number, v: number, z = 0): Pt {
  return iso(ctx.R + u, ctx.C + v, z);
}

interface RowSpec {
  readonly face: Face;
  readonly count: number;
  readonly z0: number;
  readonly z1: number;
  /** Fracción del hueco (0–1) que ocupa cada ventana. */
  readonly fill?: number;
  /** Hueco central libre (para la puerta). */
  readonly skipCenter?: boolean;
}

const DEFAULT_WINDOW_FILL = 0.5;

function windowRow(s: Sketch, b: BoxSpec, row: RowSpec, lit: () => boolean): void {
  const width = (row.fill ?? DEFAULT_WINDOW_FILL) / row.count;
  const middle = (row.count - 1) / 2;
  for (let i = 0; i < row.count; i += 1) {
    if (row.skipCenter && i === middle) continue;
    const centre = (i + 0.5) / row.count;
    s.window(b, row.face, { t0: centre - width / 2, t1: centre + width / 2, z0: row.z0, z1: row.z1 }, lit());
  }
}

function door(s: Sketch, b: BoxSpec, t0: number, t1: number, height: number): void {
  const z = b.z ?? 0;
  s.window(b, 'left', { t0, t1, z0: z, z1: z + height }, true);
}

function planks(s: Sketch, b: BoxSpec, t0: number, t1: number, height: number): void {
  const z = b.z ?? 0;
  s.window(b, 'left', { t0, t1, z0: z, z1: z + height }, false);
  const steps = 4;
  for (let i = 1; i < steps; i += 1) {
    const t = t0 + ((t1 - t0) * i) / steps;
    s.line(s.facePoint(b, 'left', t, z), s.facePoint(b, 'left', t, z + height), { faint: true });
  }
}

function flag(s: Sketch, top: Pt): void {
  s.line(top, { x: top.x, y: top.y - FLAG_HEIGHT });
  s.poly([{ x: top.x, y: top.y - FLAG_HEIGHT }, { x: top.x + 6, y: top.y - FLAG_HEIGHT + 1.8 }, { x: top.x, y: top.y - FLAG_HEIGHT + 3.6 }], 'dark', { width: FINE });
}

function bush(s: Sketch, p: Pt, radius: number): void {
  s.ellipse(p, radius, radius * 0.75, 'paper', { width: FINE });
}

/** Punto sobre el faldón delantero de un tejado a dos aguas en c (para claraboyas). */
function slopePoint(b: BoxSpec, rise: number, f: number, t: number): Pt {
  const z = (b.z ?? 0) + b.h;
  return iso(b.r + b.dr - (f * b.dr) / 2, b.c + t * b.dc, z + f * rise);
}

function skylight(s: Sketch, b: BoxSpec, rise: number, lit: boolean): void {
  s.poly([slopePoint(b, rise, 0.25, 0.38), slopePoint(b, rise, 0.25, 0.62), slopePoint(b, rise, 0.7, 0.62), slopePoint(b, rise, 0.7, 0.38)], lit ? 'dark' : 'paper', {
    width: FINE,
  });
}

function bell(s: Sketch, p: Pt): void {
  s.path(`M${p.x - 2.6},${p.y} L${p.x - 1.8},${p.y - 3.6} Q${p.x},${p.y - 5.6} ${p.x + 1.8},${p.y - 3.6} L${p.x + 2.6},${p.y} Z`, 'dark', { width: FINE });
}

// ---------------------------------------------------------------------------
// Biblioteca (lectura)
// ---------------------------------------------------------------------------

function libraryHall(ctx: DrawContext, b: BoxSpec, lit: () => boolean): void {
  const { s } = ctx;
  s.box(b);
  s.faceLine(b, 'left', 15);
  s.faceLine(b, 'right', 15);
  windowRow(s, b, { face: 'left', count: 5, z0: 5, z1: 11, skipCenter: true }, lit);
  windowRow(s, b, { face: 'left', count: 4, z0: 19, z1: 26 }, lit);
  windowRow(s, b, { face: 'right', count: 2, z0: 5, z1: 11 }, lit);
  windowRow(s, b, { face: 'right', count: 2, z0: 19, z1: 26 }, lit);
  s.pyramid(b, 9);
}

function portico(ctx: DrawContext, u: number, v0: number, v1: number): void {
  const { s } = ctx;
  s.box(box(ctx, u, v0 + 0.02, u + 0.1, v1 - 0.02, 1.5));
  const cols = 4;
  for (let i = 0; i < cols; i += 1) {
    const v = v0 + 0.05 + ((v1 - v0 - 0.1) * i) / (cols - 1);
    s.line(at(ctx, u + 0.07, v, 1.5), at(ctx, u + 0.07, v, 13), { width: 1.4 });
  }
  const slab = box(ctx, u - 0.01, v0, u + 0.1, v1, 2, 13);
  s.box(slab);
  s.gable(slab, 5, 'r');
}

function tower(ctx: DrawContext, b: BoxSpec, lit: () => boolean): void {
  const { s } = ctx;
  s.box(b);
  const top = (b.z ?? 0) + b.h;
  s.window(b, 'left', { t0: 0.3, t1: 0.7, z0: top - 14, z1: top - 6 }, lit());
  s.window(b, 'right', { t0: 0.3, t1: 0.7, z0: top - 14, z1: top - 6 }, lit());
  s.pyramid(b, 14);
  flag(s, iso(b.r + b.dr / 2, b.c + b.dc / 2, top + 14));
}

const biblioteca: Drawer = (ctx, level) => {
  const { s } = ctx;
  const lit = litCounter(ctx.progress);
  if (level === 1) {
    const b = box(ctx, 0.32, 0.3, 0.68, 0.7, 12);
    s.box(b);
    door(s, b, 0.4, 0.6, 8);
    s.window(b, 'right', { t0: 0.35, t1: 0.65, z0: 5, z1: 9 }, lit());
    s.gable(b, 9, 'c');
    return;
  }
  if (level === 2) {
    const b = box(ctx, 0.22, 0.24, 0.76, 0.76, 16);
    s.box(b);
    door(s, b, 0.42, 0.58, 10);
    windowRow(s, b, { face: 'left', count: 5, z0: 6, z1: 12, skipCenter: true }, lit);
    windowRow(s, b, { face: 'right', count: 2, z0: 6, z1: 12 }, lit);
    s.gable(b, 11, 'c');
    s.box(box(ctx, 0.76, 0.4, 0.84, 0.6, 2));
    return;
  }
  const grand = level >= 5;
  if (level >= 4) tower(ctx, grand ? box(ctx, 0.17, 0.52, 0.35, 0.7, 52) : box(ctx, 0.22, 0.58, 0.42, 0.78, 52), lit);
  const hall = grand ? box(ctx, 0.15, 0.15, 0.65, 0.72, 30) : box(ctx, 0.2, 0.2, 0.8, 0.8, 30);
  libraryHall(ctx, hall, lit);
  door(s, hall, 0.44, 0.56, 10);
  if (!grand) {
    portico(ctx, 0.8, 0.34, 0.66);
    return;
  }
  portico(ctx, 0.65, 0.2, 0.48);
  const wing = box(ctx, 0.6, 0.52, 0.88, 0.9, 13);
  s.box(wing);
  windowRow(s, wing, { face: 'left', count: 3, z0: 3, z1: 11, fill: 0.6 }, lit);
  windowRow(s, wing, { face: 'right', count: 2, z0: 3, z1: 11, fill: 0.6 }, lit);
  s.gable(wing, 6, 'r');
  bush(s, at(ctx, 0.92, 0.2), 3);
  bush(s, at(ctx, 0.92, 0.36), 2.6);
  bush(s, at(ctx, 0.9, 0.5), 2.2);
};

// ---------------------------------------------------------------------------
// Escuela (estudio)
// ---------------------------------------------------------------------------

function schoolHall(ctx: DrawContext, b: BoxSpec, lit: () => boolean): void {
  const { s } = ctx;
  s.box(b);
  s.faceLine(b, 'left', 14);
  s.faceLine(b, 'right', 14);
  windowRow(s, b, { face: 'left', count: 5, z0: 4, z1: 10, skipCenter: true }, lit);
  windowRow(s, b, { face: 'left', count: 6, z0: 18, z1: 24 }, lit);
  windowRow(s, b, { face: 'right', count: 2, z0: 4, z1: 10 }, lit);
  windowRow(s, b, { face: 'right', count: 2, z0: 18, z1: 24 }, lit);
  door(s, b, 0.45, 0.55, 9);
  const top = (b.z ?? 0) + b.h;
  const inset = 0.04;
  s.poly(
    [iso(b.r + inset, b.c + inset, top), iso(b.r + inset, b.c + b.dc - inset, top), iso(b.r + b.dr - inset, b.c + b.dc - inset, top), iso(b.r + b.dr - inset, b.c + inset, top)],
    'top',
    { faint: true, width: FINE },
  );
}

function belfry(ctx: DrawContext, b: BoxSpec): void {
  const { s } = ctx;
  s.box(b);
  const z = b.z ?? 0;
  s.window(b, 'left', { t0: 0.25, t1: 0.75, z0: z + 3, z1: z + b.h - 3 }, true);
  s.window(b, 'right', { t0: 0.25, t1: 0.75, z0: z + 3, z1: z + b.h - 3 }, true);
  s.pyramid(b, 10);
}

const escuela: Drawer = (ctx, level) => {
  const { s } = ctx;
  const lit = litCounter(ctx.progress);
  if (level === 1) {
    const b = box(ctx, 0.38, 0.3, 0.68, 0.62, 10);
    s.box(b);
    door(s, b, 0.35, 0.6, 7);
    s.gable(b, 7, 'r');
    const post = at(ctx, 0.78, 0.74);
    s.line(post, { x: post.x, y: post.y - 22 }, { width: 1.2 });
    s.line({ x: post.x - 4, y: post.y - 20 }, { x: post.x + 4, y: post.y - 20 });
    bell(s, { x: post.x, y: post.y - 15 });
    drawBench(s, ctx.R + 0.82, ctx.C + 0.42, 'c');
    return;
  }
  if (level === 2) {
    const b = box(ctx, 0.24, 0.2, 0.76, 0.8, 15);
    s.box(b);
    door(s, b, 0.45, 0.55, 10);
    windowRow(s, b, { face: 'left', count: 5, z0: 5, z1: 11, skipCenter: true }, lit);
    windowRow(s, b, { face: 'right', count: 2, z0: 5, z1: 11 }, lit);
    s.gable(b, 9, 'c');
    const bf = box(ctx, 0.46, 0.46, 0.54, 0.54, 7, 22);
    s.box(bf);
    s.window(bf, 'left', { t0: 0.25, t1: 0.75, z0: 24, z1: 28 }, true);
    s.pyramid(bf, 5);
    return;
  }
  const yard = level >= 5;
  const hall = yard ? box(ctx, 0.12, 0.12, 0.6, 0.88, 28) : box(ctx, 0.2, 0.15, 0.8, 0.85, 28);
  schoolHall(ctx, hall, lit);
  if (level >= 4) {
    const mid = yard ? box(ctx, 0.29, 0.43, 0.43, 0.57, 14, 28) : box(ctx, 0.42, 0.42, 0.58, 0.58, 14, 28);
    belfry(ctx, mid);
  }
  if (!yard) return;
  drawTree(s, at(ctx, 0.78, 0.28), 2);
  const pole = at(ctx, 0.8, 0.8);
  s.line(pole, { x: pole.x, y: pole.y - 28 }, { width: 1 });
  flag(s, { x: pole.x, y: pole.y - 19 });
  const railZ = [2.5, 5];
  for (const z of railZ) s.line(at(ctx, 0.95, 0.06, z), at(ctx, 0.95, 0.94, z), { width: FINE });
  for (let v = 0.06; v <= 0.95; v += 0.11) s.line(at(ctx, 0.95, v, 0), at(ctx, 0.95, v, 6), { width: FINE });
};

// ---------------------------------------------------------------------------
// Taller (trabajo)
// ---------------------------------------------------------------------------

function monoPitchShed(s: Sketch, b: BoxSpec, high: number): void {
  const r1 = b.r + b.dr;
  const c1 = b.c + b.dc;
  s.poly([iso(r1, b.c, 0), iso(r1, c1, 0), iso(r1, c1, b.h), iso(r1, b.c, b.h)], 'light');
  s.poly([iso(b.r, c1, 0), iso(r1, c1, 0), iso(r1, c1, b.h), iso(b.r, c1, high)], 'mid', { hatch: true });
  s.poly([iso(b.r - 0.03, b.c - 0.03, high + 0.5), iso(b.r - 0.03, c1 + 0.03, high + 0.5), iso(r1 + 0.04, c1 + 0.03, b.h - 0.5), iso(r1 + 0.04, b.c - 0.03, b.h - 0.5)], 'shadow');
}

function sawtoothRoof(s: Sketch, b: BoxSpec, teeth: number, lit: () => boolean): void {
  const z = (b.z ?? 0) + b.h;
  const rise = 9;
  const width = b.dc / teeth;
  const r1 = b.r + b.dr;
  for (let i = 0; i < teeth; i += 1) {
    const cs = b.c + i * width;
    const ce = cs + width;
    s.poly([iso(b.r, cs, z), iso(r1, cs, z), iso(r1, ce, z + rise), iso(b.r, ce, z + rise)], 'shadow');
    s.poly([iso(r1, cs, z), iso(r1, ce, z), iso(r1, ce, z + rise)], 'light');
    s.poly([iso(b.r, ce, z), iso(r1, ce, z), iso(r1, ce, z + rise), iso(b.r, ce, z + rise)], lit() ? 'dark' : 'paper', { width: FINE });
    s.line(iso(b.r + b.dr / 2, ce, z), iso(b.r + b.dr / 2, ce, z + rise), { faint: true });
  }
}

function chimney(s: Sketch, base: Pt, height: number): void {
  s.cylinder(base, 3.5, height);
  s.ellipse({ x: base.x, y: base.y - height + 4 }, 3.5, 1.75, 'none', { faint: true, width: FINE });
  const top = base.y - height - 3;
  s.path(`M${base.x},${top} q-4,-4 0,-8 q4,-4 0,-8`, 'none', { faint: true });
  s.path(`M${base.x + 3},${top - 2} q-3,-3 0,-6`, 'none', { faint: true, width: FINE });
}

function crane(ctx: DrawContext): void {
  const { s } = ctx;
  const mast = at(ctx, 0.88, 0.88);
  const height = 44;
  s.line(mast, { x: mast.x, y: mast.y - height }, { width: 1.3 });
  for (let z = 6; z < height; z += 8) s.line({ x: mast.x - 1.5, y: mast.y - z }, { x: mast.x + 1.5, y: mast.y - z - 4 }, { width: FINE });
  const tip = { x: mast.x - 30, y: mast.y - height + 1 };
  s.line({ x: mast.x + 8, y: mast.y - height }, tip, { width: 1.1 });
  s.line({ x: mast.x, y: mast.y - height - 6 }, tip, { faint: true });
  s.line({ x: mast.x, y: mast.y - height - 6 }, { x: mast.x + 8, y: mast.y - height }, { faint: true });
  s.line({ x: tip.x + 4, y: tip.y }, { x: tip.x + 4, y: tip.y + 16 }, { faint: true });
  s.poly([{ x: tip.x + 1.5, y: tip.y + 16 }, { x: tip.x + 6.5, y: tip.y + 16 }, { x: tip.x + 6.5, y: tip.y + 20 }, { x: tip.x + 1.5, y: tip.y + 20 }], 'mid', { width: FINE });
}

const taller: Drawer = (ctx, level) => {
  const { s } = ctx;
  const lit = litCounter(ctx.progress);
  if (level === 1) {
    const b = box(ctx, 0.35, 0.3, 0.7, 0.7, 9);
    monoPitchShed(s, b, 15);
    planks(s, b, 0.3, 0.7, 7);
    s.cylinder(at(ctx, 0.82, 0.22), 3, 6);
    return;
  }
  if (level === 2) {
    const b = box(ctx, 0.25, 0.22, 0.75, 0.78, 14);
    s.box(box(ctx, 0.32, 0.3, 0.4, 0.38, 26));
    s.box(b);
    planks(s, b, 0.3, 0.7, 11);
    windowRow(s, b, { face: 'right', count: 2, z0: 5, z1: 10 }, lit);
    s.gable(b, 8, 'r');
    return;
  }
  const big = level >= 5;
  if (level >= 4) chimney(s, big ? at(ctx, 0.12, 0.22) : at(ctx, 0.14, 0.14), 52);
  const hall = big ? box(ctx, 0.12, 0.35, 0.6, 0.92, 16) : level >= 4 ? box(ctx, 0.25, 0.15, 0.85, 0.85, 16) : box(ctx, 0.2, 0.15, 0.8, 0.85, 16);
  s.box(hall);
  planks(s, hall, 0.35, 0.65, 12);
  windowRow(s, hall, { face: 'left', count: 4, z0: 5, z1: 11, skipCenter: false, fill: 0.35 }, lit);
  windowRow(s, hall, { face: 'right', count: 2, z0: 5, z1: 11 }, lit);
  sawtoothRoof(s, hall, big ? 2 : 3, lit);
  if (level === 4) {
    s.box(box(ctx, 0.88, 0.68, 0.96, 0.76, 4));
    s.box(box(ctx, 0.88, 0.78, 0.96, 0.86, 4));
    s.box(box(ctx, 0.89, 0.73, 0.95, 0.81, 3, 4));
  }
  if (!big) return;
  const nave = box(ctx, 0.56, 0.05, 0.92, 0.45, 12);
  s.box(nave);
  planks(s, nave, 0.3, 0.7, 9);
  s.window(nave, 'right', { t0: 0.3, t1: 0.7, z0: 4, z1: 9 }, lit());
  s.gable(nave, 7, 'c');
  crane(ctx);
};

// ---------------------------------------------------------------------------
// Estudio de artista (creación)
// ---------------------------------------------------------------------------

function turret(s: Sketch, base: Pt, height: number, lit: () => boolean): void {
  const rx = 7;
  s.cylinder(base, rx, height);
  for (const z of [10, 24]) {
    s.poly([{ x: base.x + 1, y: base.y - z - 5 }, { x: base.x + 4, y: base.y - z - 5.5 }, { x: base.x + 4, y: base.y - z }, { x: base.x + 1, y: base.y - z + 0.5 }], lit() ? 'dark' : 'paper', {
      width: FINE,
    });
  }
  s.cone({ x: base.x, y: base.y - height }, rx + 1, 13);
}

function pergola(ctx: DrawContext): void {
  const { s } = ctx;
  const height = 11;
  const posts: readonly (readonly [number, number])[] = [[0.72, 0.1], [0.72, 0.48], [0.94, 0.1], [0.94, 0.48]];
  for (const [u, v] of posts) s.line(at(ctx, u, v), at(ctx, u, v, height), { width: 1.1 });
  s.line(at(ctx, 0.72, 0.08, height), at(ctx, 0.72, 0.5, height));
  s.line(at(ctx, 0.94, 0.08, height), at(ctx, 0.94, 0.5, height));
  for (let v = 0.12; v <= 0.48; v += 0.09) s.line(at(ctx, 0.7, v, height + 0.6), at(ctx, 0.96, v, height + 0.6), { width: FINE });
}

function easel(ctx: DrawContext): void {
  const { s } = ctx;
  const top = at(ctx, 0.85, 0.76, 15);
  for (const [u, v] of [[0.8, 0.7], [0.9, 0.72], [0.85, 0.84]] as const) s.line(top, at(ctx, u, v), { width: FINE });
  s.poly([at(ctx, 0.83, 0.69, 7), at(ctx, 0.83, 0.81, 7), at(ctx, 0.83, 0.81, 14), at(ctx, 0.83, 0.69, 14)], 'paper', { width: FINE });
  s.path(`M${at(ctx, 0.83, 0.72, 9).x},${at(ctx, 0.83, 0.72, 9).y} q2,-3 4,0`, 'none', { width: FINE });
}

const estudioArtista: Drawer = (ctx, level) => {
  const { s } = ctx;
  const lit = litCounter(ctx.progress);
  if (level === 1) {
    const b = box(ctx, 0.36, 0.32, 0.68, 0.68, 10);
    s.box(b);
    door(s, b, 0.55, 0.78, 7);
    s.gable(b, 13, 'c');
    s.faceCircle(b, 'right', { t: 0.5, z: 14 }, 2.4, lit() ? 'dark' : 'paper');
    return;
  }
  const pergolaGarden = level >= 5;
  if (pergolaGarden) turret(s, at(ctx, 0.22, 0.84), 34, lit);
  const twoFloors = level >= 3;
  const b = pergolaGarden
    ? box(ctx, 0.15, 0.2, 0.62, 0.72, 26)
    : twoFloors
      ? box(ctx, 0.25, 0.22, 0.75, 0.78, 26)
      : box(ctx, 0.28, 0.26, 0.72, 0.74, 13);
  s.box(b);
  door(s, b, 0.62, 0.78, 9);
  s.window(b, 'left', { t0: 0.16, t1: 0.4, z0: 4, z1: 10 }, lit());
  s.window(b, 'right', { t0: 0.3, t1: 0.7, z0: 4, z1: 10 }, lit());
  if (twoFloors) {
    s.faceLine(b, 'left', 13);
    s.window(b, 'left', { t0: 0.12, t1: 0.88, z0: 15, z1: 24 }, false);
    for (const t of [0.31, 0.5, 0.69]) s.line(s.facePoint(b, 'left', t, 15), s.facePoint(b, 'left', t, 24), { width: FINE });
    s.line(s.facePoint(b, 'left', 0.12, 19.5), s.facePoint(b, 'left', 0.88, 19.5), { width: FINE });
    s.window(b, 'right', { t0: 0.3, t1: 0.7, z0: 16, z1: 23 }, lit());
  }
  const rise = twoFloors ? 16 : 15;
  s.gable(b, rise, 'c');
  skylight(s, b, rise, lit());
  if (level === 4) turret(s, at(ctx, 0.8, 0.82), 34, lit);
  if (!pergolaGarden) return;
  pergola(ctx);
  easel(ctx);
  bush(s, at(ctx, 0.66, 0.86), 2.6);
  bush(s, at(ctx, 0.95, 0.62), 2.4);
};

// ---------------------------------------------------------------------------
// Plaza (otro)
// ---------------------------------------------------------------------------

function kiosk(ctx: DrawContext): void {
  const { s } = ctx;
  const base = at(ctx, 0.5, 0.5);
  s.cylinder(base, 13, 3);
  const posts = 6;
  const radius = 11;
  const tops = Array.from({ length: posts }, (_, i) => (i / posts) * Math.PI * 2 + Math.PI / posts);
  const drawPosts = (front: boolean): void => {
    for (const a of tops) {
      if (Math.sin(a) > 0 !== front) continue;
      const x = base.x + radius * Math.cos(a);
      const y = base.y - 3 + (radius / 2) * Math.sin(a);
      s.line({ x, y }, { x, y: y - 13 }, { width: 1.1 });
    }
  };
  drawPosts(false);
  s.ellipse({ x: base.x, y: base.y - 8 }, radius, radius / 2, 'none', { faint: true, width: FINE });
  drawPosts(true);
  const roofBase = { x: base.x, y: base.y - 16 };
  s.cone(roofBase, 15, 10);
  s.line({ x: roofBase.x, y: roofBase.y - 10 }, { x: roofBase.x, y: roofBase.y - 14 });
}

function monument(ctx: DrawContext): void {
  const { s } = ctx;
  s.box(box(ctx, 0.76, 0.76, 0.94, 0.94, 4));
  const shaft = box(ctx, 0.81, 0.81, 0.89, 0.89, 20, 4);
  s.box(shaft);
  s.pyramid(shaft, 6);
}

const plaza: Drawer = (ctx, level) => {
  const { s } = ctx;
  const inset = 0.08;
  s.poly([at(ctx, inset, inset), at(ctx, inset, 1 - inset), at(ctx, 1 - inset, 1 - inset), at(ctx, 1 - inset, inset)], 'road', { width: FINE });
  for (const f of [0.29, 0.5, 0.71]) {
    s.line(at(ctx, f, inset), at(ctx, f, 1 - inset), { faint: true, width: FINE });
    s.line(at(ctx, inset, f), at(ctx, 1 - inset, f), { faint: true, width: FINE });
  }
  if (level === 1) {
    s.ellipse(at(ctx, 0.5, 0.5), 5, 2.5, 'top', { width: FINE });
    return;
  }
  const trees = level >= 4;
  if (trees) {
    drawTree(s, at(ctx, 0.14, 0.14), 2);
    drawTree(s, at(ctx, 0.14, 0.86), 2);
    drawTree(s, at(ctx, 0.86, 0.14), 2);
  }
  drawLamp(s, at(ctx, 0.2, 0.5));
  drawBench(s, ctx.R + 0.5, ctx.C + 0.18, 'r');
  if (level >= 3) kiosk(ctx);
  drawBench(s, ctx.R + 0.82, ctx.C + 0.5, 'c');
  drawLamp(s, at(ctx, 0.5, 0.84));
  if (level >= 5) monument(ctx);
  else if (trees) drawTree(s, at(ctx, 0.86, 0.86), 2);
};

// ---------------------------------------------------------------------------
// Especiales (Pro)
// ---------------------------------------------------------------------------

const observatorio: Drawer = (ctx) => {
  const { s } = ctx;
  const lit = litCounter(ctx.progress);
  const base = box(ctx, 0.22, 0.22, 0.78, 0.78, 10);
  s.box(base);
  windowRow(s, base, { face: 'left', count: 3, z0: 3, z1: 8, skipCenter: true }, lit);
  door(s, base, 0.42, 0.58, 8);
  windowRow(s, base, { face: 'right', count: 2, z0: 3, z1: 8 }, lit);
  const centre = at(ctx, 0.5, 0.5, 10);
  s.cylinder(centre, 15, 12);
  const domeBase = { x: centre.x, y: centre.y - 12 };
  s.dome(domeBase, 15, 13);
  s.poly([{ x: domeBase.x - 2.2, y: domeBase.y - 12.6 }, { x: domeBase.x + 2.2, y: domeBase.y - 12.6 }, { x: domeBase.x + 2.6, y: domeBase.y + 6 }, { x: domeBase.x - 2.6, y: domeBase.y + 6 }], 'dark', {
    width: FINE,
  });
  s.line({ x: domeBase.x, y: domeBase.y - 4 }, { x: domeBase.x - 12, y: domeBase.y - 18 }, { width: 2.4 });
};

const faro: Drawer = (ctx) => {
  const { s } = ctx;
  const base = box(ctx, 0.3, 0.3, 0.7, 0.7, 6);
  s.box(base);
  door(s, base, 0.4, 0.6, 5);
  const b = at(ctx, 0.5, 0.5, 6);
  const height = 52;
  const bottomHalf = 9;
  const topHalf = 5.5;
  const at2 = (z: number): number => bottomHalf - ((bottomHalf - topHalf) * z) / height;
  const band = (z0: number, z1: number, tone: 'paper' | 'dark'): void => {
    s.poly([{ x: b.x - at2(z0), y: b.y - z0 }, { x: b.x + at2(z0), y: b.y - z0 }, { x: b.x + at2(z1), y: b.y - z1 }, { x: b.x - at2(z1), y: b.y - z1 }], tone, { width: FINE });
  };
  band(0, height, 'paper');
  band(14, 22, 'dark');
  band(32, 40, 'dark');
  s.poly([{ x: b.x, y: b.y }, { x: b.x + bottomHalf, y: b.y }, { x: b.x + topHalf, y: b.y - height }, { x: b.x, y: b.y - height }], 'none', { hatch: true, width: 0 });
  const top = b.y - height;
  s.ellipse({ x: b.x, y: top }, 8.5, 3, 'top');
  s.poly([{ x: b.x - 4, y: top - 1 }, { x: b.x + 4, y: top - 1 }, { x: b.x + 4, y: top - 10 }, { x: b.x - 4, y: top - 10 }], 'dark', { width: FINE });
  s.line({ x: b.x, y: top - 1 }, { x: b.x, y: top - 10 }, { faint: true });
  s.cone({ x: b.x, y: top - 10 }, 5.5, 6);
  for (const dx of [-1, 1]) {
    s.line({ x: b.x + dx * 7, y: top - 6 }, { x: b.x + dx * 16, y: top - 8 }, { faint: true });
    s.line({ x: b.x + dx * 7, y: top - 4 }, { x: b.x + dx * 15, y: top - 2 }, { faint: true });
  }
};

const torreReloj: Drawer = (ctx) => {
  const { s } = ctx;
  const lit = litCounter(ctx.progress);
  const t = box(ctx, 0.36, 0.36, 0.64, 0.64, 62);
  s.box(t);
  s.faceLine(t, 'left', 20);
  s.faceLine(t, 'right', 20);
  s.faceLine(t, 'left', 42);
  s.faceLine(t, 'right', 42);
  door(s, t, 0.3, 0.7, 10);
  s.window(t, 'left', { t0: 0.35, t1: 0.65, z0: 27, z1: 35 }, lit());
  s.window(t, 'right', { t0: 0.35, t1: 0.65, z0: 27, z1: 35 }, lit());
  for (const face of ['left', 'right'] as const) {
    s.faceCircle(t, face, { t: 0.5, z: 52 }, 5.5, 'paper');
    const centre = s.facePoint(t, face, 0.5, 52);
    s.line(centre, { x: centre.x, y: centre.y - 4 }, { width: 0.9 });
    s.line(centre, { x: centre.x + (face === 'left' ? 2.5 : -2.5), y: centre.y + 1 }, { width: 0.9 });
  }
  s.pyramid(t, 18);
  const apex = at(ctx, 0.5, 0.5, 80);
  s.line(apex, { x: apex.x, y: apex.y - 6 });
};

export const BUILDING_DRAWERS: Readonly<Record<BuildingId, Drawer>> = {
  biblioteca,
  escuela,
  taller,
  estudio_artista: estudioArtista,
  plaza,
  observatorio,
  faro,
  torre_reloj: torreReloj,
};

// ---------------------------------------------------------------------------
// Solares, cimientos, bloqueados y andamio
// ---------------------------------------------------------------------------

const STAKES: readonly (readonly [number, number])[] = [[0.2, 0.2], [0.2, 0.8], [0.8, 0.8], [0.8, 0.2]];

export function drawEmptyPlot(ctx: DrawContext): void {
  const { s } = ctx;
  STAKES.forEach(([u, v], i) => {
    const [nu, nv] = STAKES[(i + 1) % STAKES.length];
    s.line(at(ctx, u, v, 5), at(ctx, nu, nv, 5), { faint: true, width: FINE });
  });
  for (const [u, v] of STAKES) s.line(at(ctx, u, v), at(ctx, u, v, 6), { width: 1.1 });
}

export function drawFoundation(ctx: DrawContext): void {
  const { s } = ctx;
  s.box(box(ctx, 0.22, 0.22, 0.78, 0.78, 3));
  s.box(box(ctx, 0.32, 0.56, 0.44, 0.8, 1.5, 3));
  s.box(box(ctx, 0.34, 0.58, 0.46, 0.82, 1.5, 4.5));
  for (const [u, v] of STAKES) s.line(at(ctx, u, v, 3), at(ctx, u, v, 9), { width: FINE });
}

export function drawLockedPlot(ctx: DrawContext): void {
  const { s } = ctx;
  s.poly([at(ctx, 0.12, 0.12), at(ctx, 0.12, 0.88), at(ctx, 0.88, 0.88), at(ctx, 0.88, 0.12)], 'none', { faint: true, width: FINE });
  const post = at(ctx, 0.62, 0.5);
  s.line(post, { x: post.x, y: post.y - 13 }, { width: 1.2 });
  s.poly([{ x: post.x - 7, y: post.y - 20 }, { x: post.x + 7, y: post.y - 20 }, { x: post.x + 7, y: post.y - 12 }, { x: post.x - 7, y: post.y - 12 }], 'paper', { width: FINE });
  s.path(`M${post.x - 1.6},${post.y - 15.6} v-1.2 a1.6,1.6 0 0 1 3.2,0 v1.2`, 'none', { width: FINE });
  s.poly([{ x: post.x - 2.4, y: post.y - 15.6 }, { x: post.x + 2.4, y: post.y - 15.6 }, { x: post.x + 2.4, y: post.y - 13 }, { x: post.x - 2.4, y: post.y - 13 }], 'dark', { width: FINE });
}

/** Altura aproximada del siguiente nivel, para que el andamio la envuelva. */
const SCAFFOLD_BASE_HEIGHT = 12;
const SCAFFOLD_LEVEL_HEIGHT = 9;
const SCAFFOLD_LEDGER_STEP = 8;

export function drawScaffold(ctx: DrawContext, level: number): void {
  const { s } = ctx;
  const height = SCAFFOLD_BASE_HEIGHT + SCAFFOLD_LEVEL_HEIGHT * (level + 1);
  const lo = 0.12;
  const hi = 0.9;
  for (const [u, v] of [[hi, lo], [hi, hi], [lo, hi]] as const) s.line(at(ctx, u, v), at(ctx, u, v, height), { width: FINE });
  for (let z = SCAFFOLD_LEDGER_STEP; z <= height; z += SCAFFOLD_LEDGER_STEP) {
    s.line(at(ctx, hi, lo, z), at(ctx, hi, hi, z), { faint: true, width: FINE });
    s.line(at(ctx, lo, hi, z), at(ctx, hi, hi, z), { faint: true, width: FINE });
  }
  s.line(at(ctx, hi, lo), at(ctx, hi, hi, height), { faint: true, width: FINE });
  s.line(at(ctx, lo, hi), at(ctx, hi, hi, height), { faint: true, width: FINE });
  s.line(at(ctx, hi, lo + 0.1, height), at(ctx, hi, hi - 0.1, height), { width: 1.6 });
}
