import type { DistrictBuildingId, PieceSize } from '@/data/town-buildings';
import { FINE, iso, type BoxSpec, type Pt, type Sketch } from '@/components/town/sketch';

/**
 * Piezas a tinta (una por sesión). Cada barrio tiene un único tipo de pieza
 * con su silueta; el tamaño la hace más ancha, más alta y con más detalle, y
 * la fase de obra decide qué partes se ven: cimientos → muros → tejado →
 * ventanas y puerta → detalles. Determinista: mismos datos, mismo dibujo.
 *
 * Coordenadas de pieza: la parcela va de (0,0) a (1,1) en (u, v) —u hacia
 * delante a la izquierda, v hacia delante a la derecha— y las alturas están
 * en píxeles para una parcela del tamaño de una casilla; `k` escala todo.
 */

export interface PieceDrawContext {
  readonly s: Sketch;
  /** Esquina trasera de la parcela en la cuadrícula. */
  readonly R: number;
  readonly C: number;
  /** Lado de la parcela en casillas. */
  readonly k: number;
  /** `false` en el mapa: sin ventanitas ni lomos de libro que a ese tamaño serían manchas. */
  readonly detail: boolean;
}

export interface PieceSpec {
  readonly buildingId: DistrictBuildingId;
  readonly size: PieceSize;
  /** Índice de fase (0 = cimientos … 4 = detalles). */
  readonly phase: number;
  readonly scaffold: boolean;
}

const PHASE_WALLS = 1;
const PHASE_ROOF = 2;
const PHASE_OPENINGS = 3;
const PHASE_DETAILS = 4;

interface SizeSpec {
  /** Ancho de la planta (fracción de la parcela). */
  readonly foot: number;
  /** Altura total de los muros. */
  readonly wall: number;
  readonly storeys: number;
  readonly roof: number;
  /** Ventanas por planta en la cara larga. */
  readonly windows: number;
}

export const PIECE_SIZE_SPECS: Readonly<Record<PieceSize, SizeSpec>> = {
  XS: { foot: 0.4, wall: 9, storeys: 1, roof: 7, windows: 1 },
  S: { foot: 0.48, wall: 12, storeys: 1, roof: 9, windows: 2 },
  M: { foot: 0.56, wall: 15, storeys: 1, roof: 11, windows: 3 },
  L: { foot: 0.64, wall: 26, storeys: 2, roof: 13, windows: 3 },
  XL: { foot: 0.72, wall: 38, storeys: 3, roof: 15, windows: 4 },
};

const SLAB = 2;
const DEPTH_RATIO = 0.86;
const SMALL = new Set<PieceSize>(['XS', 'S']);

interface Footprint {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

function footprint(size: PieceSize): Footprint {
  const { foot } = PIECE_SIZE_SPECS[size];
  const depth = foot * DEPTH_RATIO;
  return { u0: 0.5 - depth / 2, v0: 0.5 - foot / 2, u1: 0.5 + depth / 2, v1: 0.5 + foot / 2 };
}

function pbox(ctx: PieceDrawContext, f: Footprint, h: number, z = 0): BoxSpec {
  const { R, C, k } = ctx;
  return { r: R + f.u0 * k, c: C + f.v0 * k, dr: (f.u1 - f.u0) * k, dc: (f.v1 - f.v0) * k, h: h * k, z: z * k };
}

function pat(ctx: PieceDrawContext, u: number, v: number, z = 0): Pt {
  return iso(ctx.R + u * ctx.k, ctx.C + v * ctx.k, z * ctx.k);
}

function grow(f: Footprint, by: number): Footprint {
  return { u0: f.u0 - by, v0: f.v0 - by, u1: f.u1 + by, v1: f.v1 + by };
}

/** Rectángulo en una cara con alturas en coordenadas de pieza. */
function opening(ctx: PieceDrawContext, b: BoxSpec, face: 'left' | 'right', rect: { t0: number; t1: number; z0: number; z1: number }, lit: boolean): void {
  ctx.s.window(b, face, { t0: rect.t0, t1: rect.t1, z0: rect.z0 * ctx.k, z1: rect.z1 * ctx.k }, lit);
}

function floorLines(ctx: PieceDrawContext, b: BoxSpec, spec: SizeSpec): void {
  const floor = spec.wall / spec.storeys;
  for (let i = 1; i < spec.storeys; i += 1) {
    const z = (SLAB + floor * i) * ctx.k;
    ctx.s.faceLine(b, 'left', z);
    ctx.s.faceLine(b, 'right', z);
  }
}

interface WindowRowSpec {
  readonly face: 'left' | 'right';
  readonly count: number;
  readonly from: number;
  readonly to: number;
  readonly floor: number;
  readonly spec: SizeSpec;
  readonly lit: (i: number) => boolean;
}

/** Ventanas repartidas en una franja de la cara, una fila por planta (salvo la baja si `floor` > 0). */
function windowRows(ctx: PieceDrawContext, b: BoxSpec, row: WindowRowSpec): void {
  const floorH = row.spec.wall / row.spec.storeys;
  const span = row.to - row.from;
  const width = (span / row.count) * 0.55;
  for (let storey = row.floor; storey < row.spec.storeys; storey += 1) {
    const z0 = SLAB + floorH * storey + floorH * 0.3;
    const z1 = SLAB + floorH * storey + floorH * 0.75;
    for (let i = 0; i < row.count; i += 1) {
      const centre = row.from + (span * (i + 0.5)) / row.count;
      opening(ctx, b, row.face, { t0: centre - width / 2, t1: centre + width / 2, z0, z1 }, row.lit(storey + i));
    }
  }
}

// ---------------------------------------------------------------------------
// Detalles comunes
// ---------------------------------------------------------------------------

function bush(ctx: PieceDrawContext, u: number, v: number, radius: number): void {
  const p = pat(ctx, u, v);
  ctx.s.ellipse({ x: p.x, y: p.y - radius * ctx.k * 0.6 }, radius * ctx.k, radius * ctx.k * 0.75, 'paper', { width: FINE });
}

function lamp(ctx: PieceDrawContext, u: number, v: number, height: number): void {
  const { s, k } = ctx;
  const base = pat(ctx, u, v);
  const top = { x: base.x, y: base.y - height * k };
  s.line(base, top, { width: FINE });
  s.poly(
    [
      { x: top.x - 1.6 * k, y: top.y },
      { x: top.x + 1.6 * k, y: top.y },
      { x: top.x + 1.2 * k, y: top.y + 2.6 * k },
      { x: top.x - 1.2 * k, y: top.y + 2.6 * k },
    ],
    'dark',
    { width: FINE },
  );
}

function smoke(ctx: PieceDrawContext, top: Pt): void {
  const k = ctx.k;
  ctx.s.path(`M${top.x},${top.y} q${-3 * k},${-3 * k} 0,${-6 * k} q${3 * k},${-3 * k} 0,${-6 * k}`, 'none', { faint: true, width: FINE });
}

function bench(ctx: PieceDrawContext, u: number, v: number): void {
  const { s } = ctx;
  const seat: Footprint = { u0: u - 0.03, v0: v - 0.09, u1: u + 0.03, v1: v + 0.09 };
  for (const [lu, lv] of [[seat.u1, seat.v0], [seat.u1, seat.v1]] as const) s.line(pat(ctx, lu, lv), pat(ctx, lu, lv, 2.5), { width: FINE });
  s.box(pbox(ctx, seat, 0.8, 2.5));
}

function flag(ctx: PieceDrawContext, base: Pt, pole: number): void {
  const { s, k } = ctx;
  const top = { x: base.x, y: base.y - pole * k };
  s.line(base, top, { width: FINE });
  s.poly([top, { x: top.x + 5 * k, y: top.y + 1.6 * k }, { x: top.x, y: top.y + 3.2 * k }], 'dark', { width: FINE });
}

function foundation(ctx: PieceDrawContext, f: Footprint, stakes: boolean): void {
  const { s } = ctx;
  const slab = grow(f, 0.04);
  s.box(pbox(ctx, slab, SLAB));
  if (!stakes) return;
  for (const [u, v] of [[slab.u0, slab.v0], [slab.u0, slab.v1], [slab.u1, slab.v1], [slab.u1, slab.v0]] as const) {
    s.line(pat(ctx, u, v, SLAB), pat(ctx, u, v, SLAB + 6), { width: FINE });
  }
  s.line(pat(ctx, slab.u1, slab.v0, SLAB + 4), pat(ctx, slab.u1, slab.v1, SLAB + 4), { faint: true, width: FINE });
}

// ---------------------------------------------------------------------------
// Casa de lectura (biblioteca): dos aguas y escaparate de libros
// ---------------------------------------------------------------------------

function readingHouse(ctx: PieceDrawContext, piece: PieceSpec, f: Footprint): void {
  const { s } = ctx;
  const spec = PIECE_SIZE_SPECS[piece.size];
  const b = pbox(ctx, f, spec.wall, SLAB);
  s.box(b);
  if (piece.phase >= PHASE_OPENINGS) {
    floorLines(ctx, b, spec);
    const floorH = spec.wall / spec.storeys;
    opening(ctx, b, 'left', { t0: 0.66, t1: 0.86, z0: SLAB, z1: SLAB + floorH * 0.72 }, true);
    opening(ctx, b, 'left', { t0: 0.12, t1: 0.52, z0: SLAB + floorH * 0.22, z1: SLAB + floorH * 0.7 }, false);
    if (ctx.detail) {
      for (let t = 0.17; t < 0.5; t += 0.05) {
        s.line(s.facePoint(b, 'left', t, (SLAB + floorH * 0.26) * ctx.k), s.facePoint(b, 'left', t, (SLAB + floorH * 0.66) * ctx.k), { width: FINE, faint: true });
      }
      windowRows(ctx, b, { face: 'left', count: spec.windows, from: 0.08, to: 0.92, floor: 1, spec, lit: (i) => i % 2 === 0 });
      windowRows(ctx, b, { face: 'right', count: Math.max(1, spec.windows - 1), from: 0.15, to: 0.85, floor: 0, spec, lit: (i) => i % 3 === 1 });
    }
  }
  if (piece.phase >= PHASE_ROOF) s.gable(b, spec.roof * ctx.k, 'c');
  if (piece.phase < PHASE_DETAILS) return;
  const ridgeU = (f.u0 + f.u1) / 2;
  const chimneyU = ridgeU + (f.u1 - ridgeU) * 0.25;
  const chimneyBase = SLAB + spec.wall + spec.roof * 0.7;
  const chimney = pbox(ctx, { u0: chimneyU - 0.035, v0: f.v0 + 0.08, u1: chimneyU + 0.035, v1: f.v0 + 0.15 }, spec.roof * 0.55, chimneyBase);
  s.box(chimney);
  smoke(ctx, pat(ctx, chimneyU, f.v0 + 0.115, chimneyBase + spec.roof * 0.55 + 2));
  bench(ctx, f.u1 + 0.1, (f.v0 + f.v1) / 2 - 0.08);
  lamp(ctx, Math.min(0.97, f.u1 + 0.12), Math.min(0.97, f.v1 + 0.06), 14);
  if (!SMALL.has(piece.size)) bush(ctx, Math.min(0.97, f.u1 + 0.08), Math.max(0.05, f.v0 - 0.02), 3);
}

// ---------------------------------------------------------------------------
// Aula (escuela): tejado plano con pretil y espadaña
// ---------------------------------------------------------------------------

function classroom(ctx: PieceDrawContext, piece: PieceSpec, f: Footprint): void {
  const { s, k } = ctx;
  const spec = PIECE_SIZE_SPECS[piece.size];
  const b = pbox(ctx, f, spec.wall, SLAB);
  s.box(b);
  const top = SLAB + spec.wall;
  if (piece.phase >= PHASE_OPENINGS) {
    floorLines(ctx, b, spec);
    const floorH = spec.wall / spec.storeys;
    opening(ctx, b, 'right', { t0: 0.38, t1: 0.62, z0: SLAB, z1: SLAB + floorH * 0.7 }, true);
    if (ctx.detail) windowRows(ctx, b, { face: 'left', count: spec.windows + 1, from: 0.06, to: 0.94, floor: 0, spec, lit: (i) => i % 2 === 1 });
    else opening(ctx, b, 'left', { t0: 0.2, t1: 0.8, z0: SLAB + floorH * 0.3, z1: SLAB + floorH * 0.7 }, false);
  }
  if (piece.phase >= PHASE_ROOF) {
    s.box(pbox(ctx, grow(f, 0.02), 2, top), 'light');
    const cot = pbox(ctx, { u0: f.u0 + 0.06, v0: 0.44, u1: f.u0 + 0.14, v1: 0.56 }, spec.roof * 0.6, top + 2);
    s.box(cot);
    s.window(cot, 'left', { t0: 0.28, t1: 0.72, z0: (top + 2 + spec.roof * 0.15) * k, z1: (top + 2 + spec.roof * 0.48) * k }, true);
    s.pyramid(cot, spec.roof * 0.35 * k);
  }
  if (piece.phase < PHASE_DETAILS) return;
  flag(ctx, pat(ctx, Math.min(0.97, f.u1 + 0.1), Math.min(0.97, f.v1 + 0.08)), spec.wall + spec.roof);
  const treeU = Math.min(0.97, f.u1 + 0.1);
  const treeV = Math.max(0.05, f.v0 + 0.04);
  s.line(pat(ctx, treeU, treeV), pat(ctx, treeU, treeV, 6), { width: FINE });
  bush(ctx, treeU, treeV, SMALL.has(piece.size) ? 2.6 : 3.6);
  if (!SMALL.has(piece.size)) bench(ctx, f.u1 + 0.1, 0.5);
}

// ---------------------------------------------------------------------------
// Caseta de herramientas (taller): tejado a un agua y puerta de tablas
// ---------------------------------------------------------------------------

function shedWalls(ctx: PieceDrawContext, b: BoxSpec, rise: number): void {
  const { s } = ctx;
  const z = b.z ?? 0;
  const r1 = b.r + b.dr;
  const c1 = b.c + b.dc;
  const top = z + b.h;
  s.poly([iso(r1, b.c, z), iso(r1, c1, z), iso(r1, c1, top), iso(r1, b.c, top)], 'light');
  s.poly([iso(b.r, c1, z), iso(r1, c1, z), iso(r1, c1, top), iso(b.r, c1, top + rise)], 'mid', { hatch: true });
  const o = 0.03 * ctx.k;
  s.poly([iso(b.r - o, b.c - o, top + rise), iso(b.r - o, c1 + o, top + rise), iso(r1 + o, c1 + o, top), iso(r1 + o, b.c - o, top)], 'shadow');
  const mid = (b.r + r1) / 2;
  s.line(iso(mid, b.c - o, top + rise / 2), iso(mid, c1 + o, top + rise / 2), { faint: true, width: FINE });
}

function toolShed(ctx: PieceDrawContext, piece: PieceSpec, f: Footprint): void {
  const { s, k } = ctx;
  const spec = PIECE_SIZE_SPECS[piece.size];
  const b = pbox(ctx, f, spec.wall, SLAB);
  if (piece.phase >= PHASE_ROOF) shedWalls(ctx, b, spec.roof * k);
  else s.box(b);
  if (piece.phase >= PHASE_OPENINGS) {
    const floorH = spec.wall / spec.storeys;
    opening(ctx, b, 'left', { t0: 0.28, t1: 0.72, z0: SLAB, z1: SLAB + floorH * 0.78 }, false);
    if (ctx.detail) {
      s.line(s.facePoint(b, 'left', 0.5, SLAB * k), s.facePoint(b, 'left', 0.5, (SLAB + floorH * 0.78) * k), { width: FINE });
      for (const t of [0.36, 0.43, 0.57, 0.64]) s.line(s.facePoint(b, 'left', t, SLAB * k), s.facePoint(b, 'left', t, (SLAB + floorH * 0.78) * k), { faint: true, width: FINE });
      windowRows(ctx, b, { face: 'left', count: 2, from: 0.1, to: 0.9, floor: 1, spec, lit: (i) => i % 2 === 0 });
    }
    opening(ctx, b, 'right', { t0: 0.35, t1: 0.65, z0: SLAB + floorH * 0.35, z1: SLAB + floorH * 0.7 }, true);
  }
  if (piece.phase < PHASE_DETAILS) return;
  const pipe = pat(ctx, f.u0 + 0.12, f.v1 - 0.1, SLAB + spec.wall + spec.roof * 0.6);
  s.cylinder(pipe, 1.6 * k, 9 * k);
  smoke(ctx, { x: pipe.x, y: pipe.y - 11 * k });
  s.cylinder(pat(ctx, Math.min(0.97, f.u1 + 0.1), Math.max(0.06, f.v0 + 0.02)), 2.6 * k, 5 * k);
  if (!SMALL.has(piece.size)) {
    const benchTop: Footprint = { u0: f.u1 + 0.06, v0: f.v1 - 0.2, u1: f.u1 + 0.12, v1: f.v1 };
    for (const v of [benchTop.v0 + 0.02, benchTop.v1 - 0.02]) s.line(pat(ctx, benchTop.u1, v), pat(ctx, benchTop.u1, v, 4), { width: FINE });
    s.box(pbox(ctx, benchTop, 1, 4));
  }
  lamp(ctx, Math.min(0.97, f.u1 + 0.12), Math.min(0.97, f.v1 + 0.08), 13);
}

// ---------------------------------------------------------------------------
// Atelier (estudio de artista): dos aguas empinado, claraboya y ojo de buey
// ---------------------------------------------------------------------------

const ATELIER_RISE = 1.4;

function atelier(ctx: PieceDrawContext, piece: PieceSpec, f: Footprint): void {
  const { s, k } = ctx;
  const spec = PIECE_SIZE_SPECS[piece.size];
  const b = pbox(ctx, f, spec.wall, SLAB);
  const rise = spec.roof * ATELIER_RISE;
  s.box(b);
  if (piece.phase >= PHASE_OPENINGS) {
    floorLines(ctx, b, spec);
    const floorH = spec.wall / spec.storeys;
    opening(ctx, b, 'left', { t0: 0.7, t1: 0.88, z0: SLAB, z1: SLAB + floorH * 0.72 }, true);
    const glassTop = SLAB + spec.wall - floorH * 0.18;
    const glassBottom = spec.storeys > 1 ? SLAB + floorH * (spec.storeys - 1) + floorH * 0.18 : SLAB + floorH * 0.25;
    opening(ctx, b, 'left', { t0: 0.1, t1: 0.6, z0: glassBottom, z1: glassTop }, false);
    if (ctx.detail) {
      for (const t of [0.27, 0.43]) s.line(s.facePoint(b, 'left', t, glassBottom * k), s.facePoint(b, 'left', t, glassTop * k), { width: FINE });
      windowRows(ctx, b, { face: 'right', count: 1, from: 0.3, to: 0.7, floor: 0, spec, lit: () => false });
    }
  }
  if (piece.phase >= PHASE_ROOF) {
    s.gable(b, rise * k, 'c');
    const disc = Math.max(1.2, spec.roof * 0.22) * k;
    s.faceCircle(b, 'right', { t: 0.5, z: (SLAB + spec.wall + rise * 0.38) * k }, disc, piece.phase >= PHASE_OPENINGS ? 'dark' : 'paper');
  }
  if (piece.phase >= PHASE_OPENINGS) {
    const zTop = (SLAB + spec.wall) * k;
    const slope = (fr: number, t: number): Pt => iso(b.r + b.dr - (fr * b.dr) / 2, b.c + t * b.dc, zTop + fr * rise * k);
    s.poly([slope(0.25, 0.4), slope(0.25, 0.62), slope(0.7, 0.62), slope(0.7, 0.4)], 'dark', { width: FINE });
  }
  if (piece.phase < PHASE_DETAILS) return;
  const easelU = Math.min(0.96, f.u1 + 0.1);
  const easelV = Math.max(0.08, f.v0 + 0.06);
  const apex = pat(ctx, easelU, easelV, 12);
  for (const [du, dv] of [[-0.04, -0.04], [0.04, -0.03], [0, 0.05]] as const) s.line(apex, pat(ctx, easelU + du, easelV + dv), { width: FINE });
  s.poly([pat(ctx, easelU - 0.01, easelV - 0.06, 5), pat(ctx, easelU - 0.01, easelV + 0.06, 5), pat(ctx, easelU - 0.01, easelV + 0.06, 11), pat(ctx, easelU - 0.01, easelV - 0.06, 11)], 'paper', { width: FINE });
  bush(ctx, Math.min(0.97, f.u1 + 0.08), Math.min(0.95, f.v1 + 0.02), SMALL.has(piece.size) ? 2.4 : 3.2);
  if (!SMALL.has(piece.size)) lamp(ctx, Math.min(0.97, f.u1 + 0.12), 0.5, 13);
}

// ---------------------------------------------------------------------------
// Quiosco (plaza): plataforma redonda, postes y cubierta cónica
// ---------------------------------------------------------------------------

const KIOSK_POSTS = 6;
const KIOSK_BALUSTERS = 10;
/** Radio en pantalla de un círculo de radio 1 casilla en la proyección 2:1. */
const ISO_RADIUS = 45;

function kiosk(ctx: PieceDrawContext, piece: PieceSpec): void {
  const { s, k } = ctx;
  const spec = PIECE_SIZE_SPECS[piece.size];
  const centre = pat(ctx, 0.5, 0.5);
  const rx = (spec.foot / 2) * ISO_RADIUS * k;
  const big = piece.size === 'L' || piece.size === 'XL';
  if (piece.size === 'XL') s.cylinder({ x: centre.x, y: centre.y + 1 * k }, rx * 1.25, 1.5 * k);
  s.cylinder(centre, rx * 1.08, SLAB * k);
  const floor = centre.y - SLAB * k;
  if (piece.phase === 0) {
    for (const dx of [-1, 1]) s.line({ x: centre.x + dx * rx, y: floor }, { x: centre.x + dx * rx, y: floor - 6 * k }, { width: FINE });
    return;
  }
  const postH = spec.wall * k;
  const angles = Array.from({ length: KIOSK_POSTS }, (_, i) => (i / KIOSK_POSTS) * Math.PI * 2 + Math.PI / KIOSK_POSTS);
  const posts = (front: boolean): void => {
    for (const a of angles) {
      if (Math.sin(a) > 0 !== front) continue;
      const x = centre.x + rx * 0.92 * Math.cos(a);
      const y = floor + ((rx * 0.92) / 2) * Math.sin(a);
      s.line({ x, y }, { x, y: y - postH }, { width: big ? 1 : FINE });
    }
  };
  posts(false);
  if (piece.phase >= PHASE_OPENINGS) {
    s.ellipse({ x: centre.x, y: floor - postH * 0.32 }, rx * 0.92, rx * 0.46, 'none', { faint: true, width: FINE });
  }
  posts(true);
  if (piece.phase >= PHASE_OPENINGS) {
    const rail = floor - postH * 0.32;
    for (let i = 1; i < KIOSK_BALUSTERS; i += 1) {
      const a = (i / KIOSK_BALUSTERS) * Math.PI;
      const x = centre.x + rx * 0.92 * Math.cos(a);
      const y = ((rx * 0.92) / 2) * Math.sin(a);
      s.line({ x, y: floor + y }, { x, y: rail + y }, { width: FINE, faint: true });
    }
  }
  if (piece.phase < PHASE_ROOF) return;
  const roofBase = { x: centre.x, y: floor - postH };
  s.cone(roofBase, rx * 1.2, spec.roof * k);
  let tip = { x: roofBase.x, y: roofBase.y - spec.roof * k };
  if (big) {
    const lantern = { x: tip.x, y: tip.y + spec.roof * 0.3 * k };
    s.cylinder(lantern, rx * 0.32, spec.roof * 0.35 * k);
    const cap = { x: lantern.x, y: lantern.y - spec.roof * 0.35 * k };
    s.cone(cap, rx * 0.42, spec.roof * 0.45 * k);
    tip = { x: cap.x, y: cap.y - spec.roof * 0.45 * k };
  }
  if (piece.phase < PHASE_DETAILS) return;
  flag(ctx, tip, 6);
  bench(ctx, 0.92, 0.3);
  lamp(ctx, 0.9, 0.88, 14);
  if (piece.size === 'XL') lamp(ctx, 0.12, 0.9, 14);
  if (!SMALL.has(piece.size)) bush(ctx, 0.95, 0.62, 2.6);
}

// ---------------------------------------------------------------------------
// Andamio y entrada
// ---------------------------------------------------------------------------

function pieceHeight(spec: SizeSpec, phase: number): number {
  if (phase < PHASE_WALLS) return SLAB + spec.wall * 0.5;
  return SLAB + spec.wall + (phase >= PHASE_ROOF ? spec.roof : 0);
}

function scaffold(ctx: PieceDrawContext, f: Footprint, height: number, storeys: number): void {
  const { s } = ctx;
  const g = grow(f, 0.06);
  const corners: readonly (readonly [number, number])[] = [[g.u1, g.v0], [g.u1, g.v1], [g.u0, g.v1]];
  for (const [u, v] of corners) s.line(pat(ctx, u, v), pat(ctx, u, v, height), { width: FINE });
  const ledgers = storeys + 1;
  for (let i = 1; i <= ledgers; i += 1) {
    const z = (height * i) / ledgers;
    s.line(pat(ctx, g.u1, g.v0, z), pat(ctx, g.u1, g.v1, z), { faint: true, width: FINE });
    s.line(pat(ctx, g.u0, g.v1, z), pat(ctx, g.u1, g.v1, z), { faint: true, width: FINE });
  }
  s.line(pat(ctx, g.u1, g.v0), pat(ctx, g.u1, g.v1, height), { faint: true, width: FINE });
  s.line(pat(ctx, g.u0, g.v1), pat(ctx, g.u1, g.v1, height), { faint: true, width: FINE });
}

type HouseDrawer = (ctx: PieceDrawContext, piece: PieceSpec, f: Footprint) => void;

const HOUSES: Readonly<Record<Exclude<DistrictBuildingId, 'plaza'>, HouseDrawer>> = {
  biblioteca: readingHouse,
  escuela: classroom,
  taller: toolShed,
  estudio_artista: atelier,
};

export function drawPiece(ctx: PieceDrawContext, piece: PieceSpec): void {
  const spec = PIECE_SIZE_SPECS[piece.size];
  const f = footprint(piece.size);
  if (piece.buildingId === 'plaza') {
    kiosk(ctx, piece);
  } else {
    foundation(ctx, f, piece.phase < PHASE_WALLS);
    if (piece.phase >= PHASE_WALLS) HOUSES[piece.buildingId](ctx, piece, f);
  }
  if (piece.scaffold) scaffold(ctx, f, pieceHeight(spec, piece.phase) + 3, spec.storeys);
}

// ---------------------------------------------------------------------------
// Manzana: las piezas antiguas, juntas
// ---------------------------------------------------------------------------

const MANZANA_BACK_ROW = 3;
const MANZANA_HEIGHTS: readonly number[] = [11, 15, 9, 13, 12];

export function drawManzana(ctx: PieceDrawContext, houses: number): void {
  const { s, k } = ctx;
  const rows = [Math.min(houses, MANZANA_BACK_ROW), Math.max(0, houses - MANZANA_BACK_ROW)];
  let index = 0;
  rows.forEach((count, row) => {
    if (count === 0) return;
    const u0 = row === 0 ? 0.12 : 0.5;
    const width = 0.84 / count;
    for (let i = 0; i < count; i += 1) {
      const v0 = 0.08 + i * width;
      const b = pbox(ctx, { u0, v0, u1: u0 + 0.34, v1: v0 + width - 0.02 }, MANZANA_HEIGHTS[index % MANZANA_HEIGHTS.length]);
      s.box(b);
      s.window(b, 'left', { t0: 0.35, t1: 0.65, z0: 0, z1: b.h * 0.55 }, true);
      s.gable(b, 6 * k, 'r');
      index += 1;
    }
  });
}
