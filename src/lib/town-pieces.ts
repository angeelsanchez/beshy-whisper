import { z } from 'zod';
import type { FocusKind } from '@/lib/focus-sessions';
import { formatMinutes } from '@/lib/build-targets';
import { DISTRICT_BY_KIND, TOWN_DAILY_CAP_MINUTES, TOWN_KINDS, townKindSchema, type TownLock } from '@/lib/town';
import {
  BUILDING_SLOTS,
  DISTRICT_BUILDING_IDS,
  HABIT_DETAILS,
  MAILBOX_SPOT,
  MANZANA_TIERS,
  PIECE_DECOR_CLEARANCE,
  PIECE_MIN_MINUTES,
  PIECE_PHASES,
  PIECE_SIZES,
  PIECE_SIZE_ADJECTIVES,
  PIECE_SIZE_MIN_MINUTES,
  PIECE_SUBDIVISIONS,
  PIECE_TYPES,
  PIECES_SHOWN_PER_DISTRICT,
  ROAD_INDEX,
  TOWN_GRID_SIZE,
  TREE_SPOTS,
  type BuildingId,
  type DistrictBuildingId,
  type GridPoint,
  type PieceSize,
  type PieceTypeDefinition,
} from '@/data/town-buildings';

/**
 * Piezas del pueblo (como los árboles de Forest): cada sesión cerrada deja
 * una pieza en el barrio de su edificio. El tipo lo fija el barrio y el
 * tamaño los minutos; una sesión abandonada deja un andamio del tamaño al que
 * llegó. Todo se deriva de `focus_sessions` (sin tablas nuevas) y es puro e
 * importable desde el cliente; el acceso a datos está en town-pieces-store.
 */

const MS_PER_MINUTE = 60_000;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const CELL_CENTRE = 0.5;

export type PieceStatus = 'finished' | 'abandoned';

export interface TownPiece {
  readonly id: string;
  readonly kind: FocusKind;
  readonly size: PieceSize;
  readonly status: PieceStatus;
  /** Inicio de la sesión (ISO). */
  readonly date: string;
  /** Solo para el dueño. */
  readonly minutes?: number;
  /** Solo para el dueño: la sesión tiene placa. */
  readonly hasNote?: boolean;
}

export interface DistrictPieces {
  readonly kind: FocusKind;
  readonly lock: TownLock;
  /** Todas las piezas del barrio (también las de la manzana o las de un barrio bloqueado). */
  readonly total: number;
  /** Más recientes primero; como mucho PIECES_SHOWN_PER_DISTRICT. Vacío si el barrio está bloqueado. */
  readonly pieces: readonly TownPiece[];
  /** Piezas antiguas agrupadas en la manzana. */
  readonly older: number;
}

// ---------------------------------------------------------------------------
// Tamaño y fases
// ---------------------------------------------------------------------------

export function pieceSizeForMinutes(minutes: number): PieceSize {
  return [...PIECE_SIZES].reverse().find((size) => minutes >= PIECE_SIZE_MIN_MINUTES[size]) ?? PIECE_SIZES[0];
}

export function piecePhaseIndex(minutes: number): number {
  return PIECE_PHASES.filter((phase) => minutes >= phase.fromMinutes).length - 1;
}

export const FINAL_PIECE_PHASE = PIECE_PHASES.length - 1;

/** Fase con la que se dibuja una pieza guardada: completa, o hasta donde llegó el andamio. */
export function storedPiecePhase(piece: Pick<TownPiece, 'status' | 'size' | 'minutes'>): number {
  if (piece.status === 'finished') return FINAL_PIECE_PHASE;
  return piecePhaseIndex(piece.minutes ?? PIECE_SIZE_MIN_MINUTES[piece.size]);
}

export interface LiveGrowth {
  readonly minutes: number;
  readonly size: PieceSize;
  /** Índice en PIECE_PHASES. */
  readonly phase: number;
  readonly phaseName: string;
  /** Siguiente tamaño y cuándo llega, o `null` en XL. */
  readonly next: { readonly size: PieceSize; readonly minutes: number } | null;
}

export function liveGrowth(minutes: number): LiveGrowth {
  const safe = Math.max(0, Math.floor(minutes));
  const size = pieceSizeForMinutes(safe);
  const phase = piecePhaseIndex(safe);
  const nextSize = PIECE_SIZES[PIECE_SIZES.indexOf(size) + 1];
  return {
    minutes: safe,
    size,
    phase,
    phaseName: PIECE_PHASES[phase].name,
    next: nextSize ? { size: nextSize, minutes: PIECE_SIZE_MIN_MINUTES[nextSize] } : null,
  };
}

export interface LiveMinutesInput {
  readonly activeMs: number;
  readonly plannedMinutes: number | null;
  /** Lo que queda del tope diario, si se sabe: más allá la pieza no crece. */
  readonly remainingTodayMinutes: number | null;
}

/** Minutos con los que se dibuja la pieza en curso (el servidor decide al cerrar). */
export function liveMinutes({ activeMs, plannedMinutes, remainingTodayMinutes }: LiveMinutesInput): number {
  const elapsed = Math.floor(Math.max(0, activeMs) / MS_PER_MINUTE);
  return Math.max(0, Math.min(elapsed, plannedMinutes ?? Infinity, remainingTodayMinutes ?? Infinity));
}

/**
 * Minutos a los que llegó una sesión abandonada (para el tamaño del andamio):
 * el tiempo activo, sin pasar de lo planeado ni del tope diario. Misma regla
 * en cliente y servidor.
 */
export function abandonedMinutes(activeMs: number, plannedMinutes: number | null): number {
  return Math.min(Math.floor(Math.max(0, activeMs) / MS_PER_MINUTE), plannedMinutes ?? TOWN_DAILY_CAP_MINUTES);
}

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

export function pieceTypeFor(kind: FocusKind): PieceTypeDefinition {
  return PIECE_TYPES[DISTRICT_BY_KIND[kind].buildingId];
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «casa de lectura mediana». */
export function pieceName(kind: FocusKind, size: PieceSize): string {
  const type = pieceTypeFor(kind);
  return `${type.name} ${PIECE_SIZE_ADJECTIVES[size][type.gender]}`;
}

/** «una casa de lectura mediana», «un aula mediana». */
export function pieceNameWithArticle(kind: FocusKind, size: PieceSize): string {
  return `${pieceTypeFor(kind).article} ${pieceName(kind, size)}`;
}

export function builtSentence(kind: FocusKind, minutes: number): string {
  return `Has construido ${pieceNameWithArticle(kind, pieceSizeForMinutes(minutes))} (${formatMinutes(minutes)})`;
}

export function scaffoldSentence(minutes: number): string {
  return `Queda un andamio de ${formatMinutes(minutes)}; nada se pierde.`;
}

/** Sesión con duración: «Si llegas a 25 min: casa de lectura mediana». */
export function targetLine(kind: FocusKind, plannedMinutes: number): string {
  return `Si llegas a ${formatMinutes(plannedMinutes)}: ${pieceName(kind, pieceSizeForMinutes(plannedMinutes))}`;
}

/** Sesión libre: qué tamaño llega después. */
export function nextSizeLine(kind: FocusKind, growth: LiveGrowth): string {
  if (!growth.next) return `Ya es ${pieceNameWithArticle(kind, growth.size)}`;
  return `A los ${formatMinutes(growth.next.minutes)}: ${pieceName(kind, growth.next.size)}`;
}

/** «Casa de lectura mediana» o «Andamio de una casa de lectura pequeña». */
export function pieceLabel(piece: Pick<TownPiece, 'kind' | 'size' | 'status'>): string {
  if (piece.status === 'abandoned') return `Andamio de ${pieceNameWithArticle(piece.kind, piece.size)}`;
  return capitalize(pieceName(piece.kind, piece.size));
}

// ---------------------------------------------------------------------------
// Filas de focus_sessions → piezas
// ---------------------------------------------------------------------------

export interface PieceSourceRow {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
  readonly planned_minutes: number | null;
  readonly valid_minutes: number | string | null;
  readonly started_at: string;
  readonly ended_at: string | null;
  readonly paused_ms: number | string | null;
}

function isTownKind(value: string): value is FocusKind {
  return (TOWN_KINDS as readonly string[]).includes(value);
}

function rowActiveMs(row: PieceSourceRow): number {
  if (!row.ended_at) return 0;
  return new Date(row.ended_at).getTime() - new Date(row.started_at).getTime() - (Number(row.paused_ms) || 0);
}

function rowMinutes(row: PieceSourceRow): number | null {
  if (row.status === 'finished') return Math.max(0, Number(row.valid_minutes) || 0);
  if (row.status === 'abandoned') return abandonedMinutes(rowActiveMs(row), row.planned_minutes);
  return null;
}

/** `null` si la sesión no deja pieza (abierta, de menos de un minuto o de un tipo desconocido). */
export function pieceFromRow(row: PieceSourceRow): TownPiece | null {
  const minutes = rowMinutes(row);
  if (minutes === null || minutes < PIECE_MIN_MINUTES || !isTownKind(row.kind)) return null;
  return {
    id: row.id,
    kind: row.kind,
    size: pieceSizeForMinutes(minutes),
    status: row.status as PieceStatus,
    date: row.started_at,
    minutes,
    hasNote: false,
  };
}

export interface BuildDistrictPiecesInput {
  readonly kind: FocusKind;
  readonly lock: TownLock;
  /** Más recientes primero. */
  readonly rows: readonly PieceSourceRow[];
  /** Filas que existen pero no se han leído (por el límite de lectura); cuentan para la manzana. */
  readonly unscanned: number;
}

export function buildDistrictPieces({ kind, lock, rows, unscanned }: BuildDistrictPiecesInput): DistrictPieces {
  const all = rows.flatMap((row) => pieceFromRow(row) ?? []);
  const total = all.length + Math.max(0, unscanned);
  if (lock) return { kind, lock, total, pieces: [], older: 0 };
  const pieces = all.slice(0, PIECES_SHOWN_PER_DISTRICT);
  return { kind, lock, total, pieces, older: total - pieces.length };
}

export function withNotes(districts: readonly DistrictPieces[], noted: ReadonlySet<string>): DistrictPieces[] {
  return districts.map((d) => ({ ...d, pieces: d.pieces.map((p) => ({ ...p, hasNote: noted.has(p.id) })) }));
}

/** Día (YYYY-MM-DD, hora de Madrid como el resto del pueblo): a un amigo no se le dice a qué hora. */
const VISITOR_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Lo que ve un amigo: solo barrios visibles, sin minutos, sin placas y sin la hora de cada sesión. */
export function toVisitorPieces(districts: readonly DistrictPieces[]): DistrictPieces[] {
  return districts
    .filter((d) => d.lock === null)
    .map((d) => ({
      ...d,
      pieces: d.pieces.map(({ id, kind, size, status, date }) => ({ id, kind, size, status, date: VISITOR_DAY.format(new Date(date)) })),
    }));
}

export function manzanaHouses(olderPieces: number): number {
  return [...MANZANA_TIERS].reverse().find((tier) => olderPieces >= tier.fromPieces)?.houses ?? 0;
}

// ---------------------------------------------------------------------------
// Colocación en el mapa
// ---------------------------------------------------------------------------

function isRoadTile(r: number, c: number): boolean {
  return r === ROAD_INDEX || c === ROAD_INDEX;
}

const SLOT_TILES = new Set(BUILDING_SLOTS.map((p) => `${p.r},${p.c}`));
const DECOR_POINTS: readonly GridPoint[] = [...TREE_SPOTS, ...HABIT_DETAILS.map((d) => d.spot), MAILBOX_SPOT];

function clearOfDecor(p: GridPoint): boolean {
  return DECOR_POINTS.every((d) => Math.hypot(d.r - p.r, d.c - p.c) >= PIECE_DECOR_CLEARANCE);
}

function subCells(r: number, c: number, keep: (i: number, j: number) => boolean): GridPoint[] {
  const cells: GridPoint[] = [];
  for (let i = 0; i < PIECE_SUBDIVISIONS; i += 1) {
    for (let j = 0; j < PIECE_SUBDIVISIONS; j += 1) {
      if (keep(i, j)) cells.push({ r: r + (i + CELL_CENTRE) / PIECE_SUBDIVISIONS, c: c + (j + CELL_CENTRE) / PIECE_SUBDIVISIONS });
    }
  }
  return cells;
}

function tiles(): GridPoint[] {
  return Array.from({ length: TOWN_GRID_SIZE * TOWN_GRID_SIZE }, (_, i) => ({ r: Math.floor(i / TOWN_GRID_SIZE), c: i % TOWN_GRID_SIZE }));
}

const LANE = Math.floor(PIECE_SUBDIVISIONS / 2);

/** Parcelas en casillas libres (ni calle ni parcela de edificio), lejos de árboles y detalles. */
const LOT_CELLS: readonly GridPoint[] = tiles()
  .filter(({ r, c }) => !isRoadTile(r, c) && !SLOT_TILES.has(`${r},${c}`))
  .flatMap(({ r, c }) => subCells(r, c, () => true))
  .filter(clearOfDecor);

/** Aceras: los bordes de las calles (sin el carril central ni el cruce), para el barrio del cruce. */
const SIDEWALK_CELLS: readonly GridPoint[] = tiles()
  .filter(({ r, c }) => isRoadTile(r, c) && !(r === ROAD_INDEX && c === ROAD_INDEX))
  .flatMap(({ r, c }) => subCells(r, c, (i, j) => (r === ROAD_INDEX ? i !== LANE : j !== LANE)))
  .filter(clearOfDecor);

export interface PlotClaimant {
  readonly id: DistrictBuildingId;
  /** Índices de `cells`, de la más cercana a la más lejana. */
  readonly ranking: readonly number[];
}

function rankCells(cells: readonly GridPoint[], centre: GridPoint): number[] {
  const distance = (p: GridPoint): number => Math.hypot(p.r - centre.r, p.c - centre.c);
  return cells
    .map((_, i) => i)
    .sort((a, b) => distance(cells[a]) - distance(cells[b]) || cells[a].r - cells[b].r || cells[a].c - cells[b].c);
}

/**
 * Por turnos, cada barrio toma su parcela libre más cercana (hasta la manzana
 * y PIECES_SHOWN_PER_DISTRICT sueltas): reparto justo y estable. Si se acaban
 * las parcelas, el barrio se queda con las que tenga.
 */
export function allocatePlots(cells: readonly GridPoint[], claimants: readonly PlotClaimant[]): Partial<Record<DistrictBuildingId, GridPoint[]>> {
  const out: Partial<Record<DistrictBuildingId, GridPoint[]>> = {};
  const taken = new Set<number>();
  for (let round = 0; round <= PIECES_SHOWN_PER_DISTRICT; round += 1) {
    for (const claimant of claimants) {
      const cell = claimant.ranking.find((index) => !taken.has(index));
      const list = (out[claimant.id] ??= []);
      if (cell === undefined) continue;
      taken.add(cell);
      list.push(cells[cell]);
    }
  }
  return out;
}

/**
 * Parcelas de pieza de cada barrio, de la más cercana a su edificio a la más
 * lejana. La primera es la de la manzana; el resto, de las piezas sueltas.
 * Solo depende de la colocación de los edificios: mismas posiciones, mismas parcelas.
 */
export function piecePlots(layout: Readonly<Record<BuildingId, number>>): Readonly<Record<DistrictBuildingId, readonly GridPoint[]>> {
  const lot: PlotClaimant[] = [];
  const street: PlotClaimant[] = [];
  for (const id of DISTRICT_BUILDING_IDS) {
    const slot = BUILDING_SLOTS[layout[id]];
    if (!slot) continue;
    const centre = { r: slot.r + CELL_CENTRE, c: slot.c + CELL_CENTRE };
    if (isRoadTile(slot.r, slot.c)) street.push({ id, ranking: rankCells(SIDEWALK_CELLS, centre) });
    else lot.push({ id, ranking: rankCells(LOT_CELLS, centre) });
  }
  const plots = { ...allocatePlots(LOT_CELLS, lot), ...allocatePlots(SIDEWALK_CELLS, street) };
  return Object.fromEntries(DISTRICT_BUILDING_IDS.map((id) => [id, plots[id] ?? []])) as Record<DistrictBuildingId, GridPoint[]>;
}

/** Semilla estable a partir del id de la sesión (FNV-1a, 32 bits). */
export function pieceSeed(id: string): number {
  let hash = FNV_OFFSET;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash;
}

export interface PlacedPiece {
  readonly piece: TownPiece;
  readonly plot: GridPoint;
}

export interface PiecePlacement {
  readonly placed: readonly PlacedPiece[];
  /** Piezas (las más antiguas) que no caben sueltas: van a la manzana. */
  readonly overflow: number;
}

/**
 * Cada pieza va a la parcela que marca su semilla (o la siguiente libre).
 * Se colocan de la más antigua a la más reciente para que una pieza nueva no
 * mueva a las de antes.
 */
export function placePieces(pieces: readonly TownPiece[], plots: readonly GridPoint[]): PiecePlacement {
  const cells = plots.slice(1);
  const newestFirst = [...pieces].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const kept = newestFirst.slice(0, cells.length);
  const taken = cells.map(() => false);
  const placed = kept.reverse().map((piece): PlacedPiece => {
    let index = pieceSeed(piece.id) % cells.length;
    while (taken[index]) index = (index + 1) % cells.length;
    taken[index] = true;
    return { piece, plot: cells[index] };
  });
  return { placed, overflow: pieces.length - kept.length };
}

// ---------------------------------------------------------------------------
// Validación (Zod)
// ---------------------------------------------------------------------------

export const piecesQuerySchema = z.object({ district: townKindSchema.optional() }).strict();
