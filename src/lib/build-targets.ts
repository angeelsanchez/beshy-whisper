import { DISTRICTS, MAX_BUILDING_LEVEL, type DistrictBuildingId } from '@/data/town-buildings';
import type { FocusKind } from '@/lib/focus-sessions';
import {
  BASE_DISTRICT_COOLDOWN_DAYS,
  clampLevel,
  levelForMinutes,
  levelProgress,
  minutesForLevel,
  type TownGrowth,
  type TownView,
} from '@/lib/town';

/**
 * «¿Qué quieres construir?»: el `kind` de una sesión de foco es, para el
 * usuario, el edificio al que van sus minutos. Aquí vive la traducción
 * kind ↔ edificio y todo el texto que la acompaña. Puro y apto para el
 * cliente (no carga nada del servidor).
 */

export const BUILD_TARGET_PARAM = 'construir';
export const LAST_BUILD_TARGET_KEY = 'beshy-focus-build-target';

const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = 60_000;
const SINGLE_UNIT_MINUTES: readonly number[] = [1, MINUTES_PER_HOUR];

export interface BuildTarget {
  readonly kind: FocusKind;
  readonly buildingId: DistrictBuildingId;
  readonly name: string;
  /** Artículo para «Tu barrio será la biblioteca / el taller». */
  readonly article: 'el' | 'la';
}

const ARTICLES: Readonly<Record<DistrictBuildingId, 'el' | 'la'>> = {
  biblioteca: 'la',
  escuela: 'la',
  taller: 'el',
  estudio_artista: 'el',
  plaza: 'la',
};

export const BUILD_TARGETS: readonly BuildTarget[] = DISTRICTS.map((d) => ({
  kind: d.kind,
  buildingId: d.buildingId,
  name: d.name,
  article: ARTICLES[d.buildingId],
}));

const FALLBACK_TARGET = BUILD_TARGETS[BUILD_TARGETS.length - 1];

export function buildTargetFor(kind: FocusKind): BuildTarget {
  return BUILD_TARGETS.find((t) => t.kind === kind) ?? FALLBACK_TARGET;
}

export function buildTargetName(kind: FocusKind): string {
  return buildTargetFor(kind).name;
}

function lower(kind: FocusKind): string {
  return buildTargetName(kind).toLowerCase();
}

/** `?construir=biblioteca` → `'lectura'`. Solo acepta ids de edificio conocidos. */
export function kindFromBuildParam(value: string | null | undefined): FocusKind | null {
  return BUILD_TARGETS.find((t) => t.buildingId === value)?.kind ?? null;
}

export function buildHref(kind: FocusKind): string {
  return `/focus?${BUILD_TARGET_PARAM}=${buildTargetFor(kind).buildingId}`;
}

function isKnownKind(value: unknown): value is FocusKind {
  return BUILD_TARGETS.some((t) => t.kind === value);
}

/** Último edificio elegido en este dispositivo (preferencia local, nunca imprescindible). */
export function readLastBuildTarget(): FocusKind | null {
  try {
    const value = globalThis.localStorage?.getItem(LAST_BUILD_TARGET_KEY);
    return isKnownKind(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveLastBuildTarget(kind: FocusKind): void {
  try {
    globalThis.localStorage?.setItem(LAST_BUILD_TARGET_KEY, kind);
  } catch {
    // Sin almacenamiento (modo privado, bloqueado): solo se pierde la preselección.
  }
}

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

export function formatMinutes(minutes: number): string {
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

function missing(minutes: number): string {
  return `${SINGLE_UNIT_MINUTES.includes(minutes) ? 'falta' : 'faltan'} ${formatMinutes(minutes)}`;
}

export interface BuildProgressInput {
  readonly minutes: number;
  readonly levelCap: number;
}

/** «Nivel 2 · faltan 3 h 20 min para el nivel 3» (o el aviso de tope del plan). */
export function buildProgressLine({ minutes, levelCap }: BuildProgressInput): string {
  const built = levelForMinutes(Math.max(0, minutes));
  if (built >= levelCap) {
    return levelCap >= MAX_BUILDING_LEVEL ? 'Nivel máximo · las horas se guardan' : 'Nivel máximo de tu plan · las horas se guardan';
  }
  const prefix = built === 0 ? 'Solar' : `Nivel ${built}`;
  return `${prefix} · ${missing(minutesForLevel(built + 1) - minutes)} para el nivel ${built + 1}`;
}

/** Nombre del nivel visible («Caseta de libros») o `null` si no añade nada (solar o igual al edificio). */
export function buildLevelName(kind: FocusKind, { minutes, levelCap }: BuildProgressInput): string | null {
  const def = DISTRICTS.find((d) => d.kind === kind) ?? DISTRICTS[DISTRICTS.length - 1];
  const level = clampLevel(levelForMinutes(Math.max(0, minutes)), levelCap);
  const name = def.levelNames[level];
  return level === 0 || name === def.name ? null : name;
}

export function runningHeader(kind: FocusKind): string {
  return `Construyendo: ${buildTargetName(kind)}`;
}

export function growthHeadline(kind: FocusKind, minutes: number): string {
  return `Tu ${lower(kind)} ha crecido: +${formatMinutes(minutes)}`;
}

/** Línea extra al terminar: subida de nivel o tiempo guardado en un barrio que el plan no muestra. */
export function growthDetail(growth: TownGrowth): string | null {
  if (growth.lock) return `Este tiempo queda guardado en tu ${growth.name.toLowerCase()}. Con Plus se ve en tu pueblo.`;
  if (growth.leveledUp) return `Ha llegado al nivel ${growth.levelAfter}: ${growth.levelName.toLowerCase()}.`;
  return null;
}

export function plaqueLabel(kind: FocusKind): string {
  return `¿En qué has trabajado? (quedará como placa en tu ${lower(kind)})`;
}

export function baseDistrictConfirmation(kind: FocusKind): string {
  const target = buildTargetFor(kind);
  return `Tu barrio será ${target.article} ${target.name.toLowerCase()}. Podrás cambiarlo en ${BASE_DISTRICT_COOLDOWN_DAYS} días.`;
}

// ---------------------------------------------------------------------------
// Tarjetas del selector
// ---------------------------------------------------------------------------

export interface BuildCard {
  readonly target: BuildTarget;
  /** Bloqueada por el plan (Base con barrio ya elegido y no es este). */
  readonly locked: boolean;
  /** `null` si no hay datos del pueblo o la tarjeta está bloqueada. */
  readonly levelName: string | null;
  readonly progressLine: string | null;
  /** 0–1 dentro del nivel. */
  readonly progress: number | null;
  readonly minutes: number;
}

export interface BuildChoice {
  readonly cards: readonly BuildCard[];
  /** Base sin barrio elegido: la primera elección lo fija. */
  readonly needsDistrictChoice: boolean;
  readonly levelCap: number | null;
}

export function isTargetLocked(town: TownView, kind: FocusKind): boolean {
  return !town.limits.allDistricts && town.settings.baseDistrictChosen && kind !== town.settings.baseDistrict;
}

export function needsDistrictChoice(town: TownView | null): boolean {
  return town !== null && !town.limits.allDistricts && !town.settings.baseDistrictChosen;
}

function minutesFor(town: TownView, kind: FocusKind): number {
  return town.districts.find((d) => d.kind === kind)?.minutes ?? 0;
}

export function buildChoice(town: TownView | null): BuildChoice {
  if (!town) {
    return {
      cards: BUILD_TARGETS.map((target) => ({ target, locked: false, levelName: null, progressLine: null, progress: null, minutes: 0 })),
      needsDistrictChoice: false,
      levelCap: null,
    };
  }
  const levelCap = town.limits.maxLevel;
  const cards = BUILD_TARGETS.map((target): BuildCard => {
    const minutes = minutesFor(town, target.kind);
    const locked = isTargetLocked(town, target.kind);
    const input = { minutes, levelCap };
    return {
      target,
      locked,
      levelName: locked ? null : buildLevelName(target.kind, input),
      progressLine: locked ? null : buildProgressLine(input),
      progress: locked ? null : levelProgress(minutes, levelCap),
      minutes,
    };
  });
  return { cards, needsDistrictChoice: needsDistrictChoice(town), levelCap };
}

export interface InitialTargetInput {
  readonly requested: FocusKind | null;
  readonly stored: FocusKind | null;
  readonly town: TownView | null;
}

/** Preselección: lo pedido por enlace, si no lo último elegido, si no el barrio de Base; nunca una bloqueada. */
export function pickInitialTarget({ requested, stored, town }: InitialTargetInput): FocusKind {
  const allowed = (kind: FocusKind | null): kind is FocusKind => kind !== null && !(town && isTargetLocked(town, kind));
  if (allowed(requested)) return requested;
  if (allowed(stored)) return stored;
  if (town && !town.limits.allDistricts) return town.settings.baseDistrict;
  return BUILD_TARGETS[0].kind;
}

/** Minutos que suma la sesión en curso (estimación del cliente; manda el servidor). */
export function estimateMinutes(baseMinutes: number, activeMs: number): number {
  return baseMinutes + Math.floor(Math.max(0, activeMs) / MS_PER_MINUTE);
}

// ---------------------------------------------------------------------------
// Historial
// ---------------------------------------------------------------------------

export interface BuildSessionLike {
  readonly kind: FocusKind;
  readonly status: string;
  readonly startedAt: string;
  readonly validMinutes: number;
}

export interface BuildDayEntry {
  readonly kind: FocusKind;
  readonly minutes: number;
}

/** Misma clave de día local que el historial del servidor (YYYY-MM-DD). */
function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Minutos que cada día han ido a cada edificio (solo sesiones terminadas que cuentan). */
export function buildsByDay(sessions: readonly BuildSessionLike[]): ReadonlyMap<string, readonly BuildDayEntry[]> {
  const totals = new Map<string, Map<FocusKind, number>>();
  for (const s of sessions) {
    if (s.status !== 'finished' || s.validMinutes <= 0) continue;
    const key = dayKey(s.startedAt);
    const day = totals.get(key) ?? new Map<FocusKind, number>();
    day.set(s.kind, (day.get(s.kind) ?? 0) + s.validMinutes);
    totals.set(key, day);
  }
  return new Map(
    [...totals].map(([key, day]) => [
      key,
      BUILD_TARGETS.flatMap((t) => {
        const minutes = day.get(t.kind);
        return minutes === undefined ? [] : [{ kind: t.kind, minutes }];
      }),
    ]),
  );
}

export function buildDayLine(entry: BuildDayEntry): string {
  return `${buildTargetName(entry.kind)} · ${formatMinutes(entry.minutes)}`;
}
