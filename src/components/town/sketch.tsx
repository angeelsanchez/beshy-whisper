import type { ReactElement } from 'react';

/**
 * Kit de dibujo a tinta para el pueblo: proyección isométrica 2:1 y
 * primitivas (cajas, tejados, ventanas, cilindros) que se componen en
 * edificios. Solo trazo `currentColor` y rellenos de tinta mezclada con el
 * papel (`color-mix`), opacos para que lo de detrás no se transparente.
 */

export const TILE_HALF_W = 32;
export const TILE_HALF_H = 16;

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export function iso(r: number, c: number, z = 0): Pt {
  return { x: (c - r) * TILE_HALF_W, y: (c + r) * TILE_HALF_H - z };
}

export function toPoints(points: readonly Pt[]): string {
  return points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ');
}

const PRECISION = 100;

function round(value: number): number {
  return Math.round(value * PRECISION) / PRECISION;
}

function inkMix(percent: number): string {
  return `color-mix(in srgb, rgb(var(--ink-rgb)) ${percent}%, rgb(var(--field-rgb)))`;
}

export type Tone = 'paper' | 'top' | 'light' | 'mid' | 'dark' | 'road' | 'ink' | 'shadow' | 'none';

const TONE_PERCENT: Readonly<Record<Exclude<Tone, 'paper' | 'none'>, number>> = {
  top: 3,
  light: 7,
  road: 9,
  shadow: 12,
  mid: 18,
  dark: 62,
  ink: 88,
};

export function toneFill(tone: Tone): string {
  if (tone === 'none') return 'none';
  if (tone === 'paper') return 'rgb(var(--field-rgb))';
  return inkMix(TONE_PERCENT[tone]);
}

export const STROKE = 1.1;
export const FINE = 0.7;
const FAINT_OPACITY = 0.45;
const RIDGE_OVERHANG = 0.04;
const ROOF_COURSES: readonly number[] = [1 / 3, 2 / 3];
/** Longitud en pantalla de una unidad de cuadrícula a lo largo de r o c. */
const TILE_EDGE = Math.hypot(TILE_HALF_W, TILE_HALF_H);

export interface BoxSpec {
  readonly r: number;
  readonly c: number;
  readonly dr: number;
  readonly dc: number;
  readonly h: number;
  readonly z?: number;
}

export interface ShapeOptions {
  readonly hatch?: boolean;
  readonly width?: number;
  readonly faint?: boolean;
}

export type Face = 'left' | 'right';

export interface FaceRect {
  /** Fracciones a lo largo de la cara (0 = esquina trasera). */
  readonly t0: number;
  readonly t1: number;
  /** Alturas absolutas sobre el suelo. */
  readonly z0: number;
  readonly z1: number;
}

/** Recolector de elementos SVG con claves estables. */
export class Sketch {
  private readonly items: ReactElement[] = [];
  private next = 0;

  /** `stroke`: grosor de los contornos por defecto (las piezas pequeñas usan uno más fino). */
  constructor(
    private readonly hatchId: string,
    private readonly stroke: number = STROKE,
  ) {}

  private key(): string {
    this.next += 1;
    return `k${this.next}`;
  }

  get nodes(): readonly ReactElement[] {
    return this.items;
  }

  poly(points: readonly Pt[], tone: Tone, options: ShapeOptions = {}): this {
    const pts = toPoints(points);
    this.items.push(
      <polygon
        key={this.key()}
        points={pts}
        fill={toneFill(tone)}
        stroke="currentColor"
        strokeWidth={options.width ?? this.stroke}
        strokeOpacity={options.faint ? FAINT_OPACITY : 1}
        strokeLinejoin="round"
      />,
    );
    if (options.hatch) {
      this.items.push(<polygon key={this.key()} points={pts} fill={`url(#${this.hatchId})`} stroke="none" />);
    }
    return this;
  }

  line(a: Pt, b: Pt, options: ShapeOptions = {}): this {
    this.items.push(
      <line
        key={this.key()}
        x1={round(a.x)}
        y1={round(a.y)}
        x2={round(b.x)}
        y2={round(b.y)}
        stroke="currentColor"
        strokeWidth={options.width ?? FINE}
        strokeOpacity={options.faint ? FAINT_OPACITY : 1}
        strokeLinecap="round"
      />,
    );
    return this;
  }

  path(d: string, tone: Tone, options: ShapeOptions = {}): this {
    this.items.push(
      <path
        key={this.key()}
        d={d}
        fill={toneFill(tone)}
        stroke="currentColor"
        strokeWidth={options.width ?? this.stroke}
        strokeOpacity={options.faint ? FAINT_OPACITY : 1}
        strokeLinejoin="round"
        strokeLinecap="round"
      />,
    );
    if (options.hatch) {
      this.items.push(<path key={this.key()} d={d} fill={`url(#${this.hatchId})`} stroke="none" />);
    }
    return this;
  }

  ellipse(center: Pt, rx: number, ry: number, tone: Tone, options: ShapeOptions = {}): this {
    this.items.push(
      <ellipse
        key={this.key()}
        cx={round(center.x)}
        cy={round(center.y)}
        rx={rx}
        ry={ry}
        fill={toneFill(tone)}
        stroke={tone === 'shadow' ? 'none' : 'currentColor'}
        strokeWidth={options.width ?? this.stroke}
        strokeOpacity={options.faint ? FAINT_OPACITY : 1}
      />,
    );
    return this;
  }

  /** Caja con sus tres caras visibles: techo, cara izquierda (luz) y derecha (sombra rayada). */
  box(b: BoxSpec, top: Tone = 'top'): this {
    const z = b.z ?? 0;
    const r1 = b.r + b.dr;
    const c1 = b.c + b.dc;
    this.poly([iso(r1, b.c, z), iso(r1, c1, z), iso(r1, c1, z + b.h), iso(r1, b.c, z + b.h)], 'light');
    this.poly([iso(b.r, c1, z), iso(r1, c1, z), iso(r1, c1, z + b.h), iso(b.r, c1, z + b.h)], 'mid', { hatch: true });
    this.poly([iso(b.r, b.c, z + b.h), iso(b.r, c1, z + b.h), iso(r1, c1, z + b.h), iso(r1, b.c, z + b.h)], top);
    return this;
  }

  /** Punto de una cara: izquierda = plano r = r1 (avanza en c); derecha = plano c = c1 (avanza en r). */
  facePoint(b: BoxSpec, face: Face, t: number, z: number): Pt {
    if (face === 'left') return iso(b.r + b.dr, b.c + t * b.dc, z);
    return iso(b.r + t * b.dr, b.c + b.dc, z);
  }

  /** Ventana (o puerta) en una cara. `lit` = rellena de tinta. */
  window(b: BoxSpec, face: Face, rect: FaceRect, lit: boolean): this {
    const p = (t: number, z: number): Pt => this.facePoint(b, face, t, z);
    return this.poly([p(rect.t0, rect.z0), p(rect.t1, rect.z0), p(rect.t1, rect.z1), p(rect.t0, rect.z1)], lit ? 'dark' : 'paper', {
      width: FINE,
    });
  }

  /** Línea horizontal en una cara (forjados, cornisas). */
  faceLine(b: BoxSpec, face: Face, z: number): this {
    return this.line(this.facePoint(b, face, 0, z), this.facePoint(b, face, 1, z), { width: FINE });
  }

  /** Tejado a dos aguas. `axis: 'c'` = cumbrera paralela a c (el piñón mira a la derecha). */
  gable(b: BoxSpec, rise: number, axis: 'r' | 'c'): this {
    const z = (b.z ?? 0) + b.h;
    const o = RIDGE_OVERHANG;
    const r0 = b.r - o;
    const r1 = b.r + b.dr + o;
    const c0 = b.c - o;
    const c1 = b.c + b.dc + o;
    if (axis === 'c') {
      const rm = b.r + b.dr / 2;
      this.poly([iso(r0, c0, z), iso(r0, c1, z), iso(rm, c1, z + rise), iso(rm, c0, z + rise)], 'mid');
      this.poly([iso(b.r, b.c + b.dc, z), iso(b.r + b.dr, b.c + b.dc, z), iso(rm, b.c + b.dc, z + rise)], 'mid', { hatch: true });
      this.poly([iso(r1, c0, z), iso(r1, c1, z), iso(rm, c1, z + rise), iso(rm, c0, z + rise)], 'shadow');
      for (const f of ROOF_COURSES) {
        const rr = r1 + (rm - r1) * f;
        this.line(iso(rr, c0, z + rise * f), iso(rr, c1, z + rise * f), { faint: true });
      }
      return this;
    }
    const cm = b.c + b.dc / 2;
    this.poly([iso(r0, c0, z), iso(r1, c0, z), iso(r1, cm, z + rise), iso(r0, cm, z + rise)], 'mid');
    this.poly([iso(b.r + b.dr, b.c, z), iso(b.r + b.dr, b.c + b.dc, z), iso(b.r + b.dr, cm, z + rise)], 'light');
    this.poly([iso(r0, c1, z), iso(r1, c1, z), iso(r1, cm, z + rise), iso(r0, cm, z + rise)], 'mid', { hatch: true });
    for (const f of ROOF_COURSES) {
      const cc = c1 + (cm - c1) * f;
      this.line(iso(r0, cc, z + rise * f), iso(r1, cc, z + rise * f), { faint: true });
    }
    return this;
  }

  /** Tejado a cuatro aguas / pirámide. */
  pyramid(b: BoxSpec, rise: number): this {
    const z = (b.z ?? 0) + b.h;
    const r1 = b.r + b.dr;
    const c1 = b.c + b.dc;
    const apex = iso(b.r + b.dr / 2, b.c + b.dc / 2, z + rise);
    this.poly([iso(r1, b.c, z), iso(r1, c1, z), apex], 'shadow');
    this.poly([iso(b.r, c1, z), iso(r1, c1, z), apex], 'mid', { hatch: true });
    return this;
  }

  /** Cilindro en pantalla: base centrada en `base`, radio horizontal `rx`. */
  cylinder(base: Pt, rx: number, h: number): this {
    const ry = rx / 2;
    const top = { x: base.x, y: base.y - h };
    const d = [
      `M${round(base.x - rx)},${round(base.y)}`,
      `A${rx},${ry} 0 0 0 ${round(base.x + rx)},${round(base.y)}`,
      `L${round(top.x + rx)},${round(top.y)}`,
      `A${rx},${ry} 0 0 1 ${round(top.x - rx)},${round(top.y)}`,
      'Z',
    ].join(' ');
    this.path(d, 'light');
    const shade = `M${round(base.x)},${round(base.y + ry)} A${rx},${ry} 0 0 0 ${round(base.x + rx)},${round(base.y)} L${round(top.x + rx)},${round(top.y)} A${rx},${ry} 0 0 1 ${round(top.x)},${round(top.y + ry)} Z`;
    this.path(shade, 'mid', { hatch: true, width: FINE });
    return this.ellipse(top, rx, ry, 'top');
  }

  /** Cono sobre un círculo de radio `rx` centrado en `base`. */
  cone(base: Pt, rx: number, rise: number): this {
    const ry = rx / 2;
    const d = `M${round(base.x - rx)},${round(base.y)} A${rx},${ry} 0 0 0 ${round(base.x + rx)},${round(base.y)} L${round(base.x)},${round(base.y - rise)} Z`;
    this.path(d, 'mid');
    const shade = `M${round(base.x)},${round(base.y + ry)} A${rx},${ry} 0 0 0 ${round(base.x + rx)},${round(base.y)} L${round(base.x)},${round(base.y - rise)} Z`;
    return this.path(shade, 'shadow', { hatch: true, width: FINE });
  }

  /** Cúpula semielíptica sobre un círculo. */
  dome(base: Pt, rx: number, rise: number): this {
    const ry = rx / 2;
    const d = `M${round(base.x - rx)},${round(base.y)} A${rx},${rise} 0 0 1 ${round(base.x + rx)},${round(base.y)} A${rx},${ry} 0 0 1 ${round(base.x - rx)},${round(base.y)} Z`;
    return this.path(d, 'top');
  }

  /** Círculo dibujado en el plano de una cara (reloj, ventana redonda). */
  faceCircle(b: BoxSpec, face: Face, center: { readonly t: number; readonly z: number }, radius: number, tone: Tone): this {
    const steps = 16;
    const span = face === 'left' ? b.dc : b.dr;
    const points = Array.from({ length: steps }, (_, i) => {
      const angle = (i / steps) * Math.PI * 2;
      const t = center.t + (Math.cos(angle) * radius) / (span * TILE_EDGE);
      return this.facePoint(b, face, t, center.z + Math.sin(angle) * radius);
    });
    return this.poly(points, tone, { width: FINE });
  }
}

/** Plantilla de rayado (sombra a tinta) para el `<defs>` del mapa. */
export function HatchPattern({ id }: { readonly id: string }): ReactElement {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={3.2} height={3.2} patternTransform="rotate(55)">
      <line x1={0} y1={0} x2={0} y2={3.2} stroke="currentColor" strokeWidth={0.55} strokeOpacity={0.38} />
    </pattern>
  );
}
