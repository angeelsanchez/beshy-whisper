import { z } from 'zod';
import type { FocusKind } from '@/lib/focus-sessions';
import type { PlanCode } from '@/lib/pricing';
import {
  BUILDING_IDS,
  BUILDING_SLOTS,
  DEFAULT_LAYOUT,
  DISTRICTS,
  HABIT_DETAILS,
  LEVEL_THRESHOLD_MINUTES,
  MAX_BUILDING_LEVEL,
  MAX_TREE_STAGE,
  SPECIAL_BUILDINGS,
  TREE_SPOTS,
  type BuildingId,
  type DistrictBuildingId,
  type DistrictDefinition,
  type HabitDetailKind,
  type SpecialBuildingId,
  type SpecialDefinition,
  type SpecialMetric,
} from '@/data/town-buildings';

/**
 * «Pueblo a tinta» (docs/PLAN_PRODUCTO_V2.md §2): lógica pura, sin BD,
 * importable desde el cliente. El pueblo es una función de los datos reales
 * (minutos válidos de foco por tipo, sapos comidos, hábitos cumplidos) y de
 * los ajustes del usuario: el cliente nunca declara nada. Acceso a datos en
 * src/lib/town-store.ts.
 */

export const TOWN_KINDS = ['lectura', 'estudio', 'trabajo', 'creacion', 'otro'] as const satisfies readonly FocusKind[];

/** Igual que FOCUS_DAILY_CAP_MINUTES (el servidor ya recorta los minutos válidos); aquí solo se muestra. */
export const TOWN_DAILY_CAP_MINUTES = 240;
export const TOWN_NAME_MAX = 40;
export const VISIT_NOTE_MAX = 140;
export const PLAQUES_LIMIT = 30;
export const OWNER_NOTES_LIMIT = 50;
export const BASE_DISTRICT_COOLDOWN_DAYS = 7;
export const DEFAULT_TOWN_TITLE = 'Tu pueblo';
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;
const FULL_PROGRESS = 1;
/** Sin tabuladores, saltos de línea ni otros caracteres de control. */
const SINGLE_LINE = /^[^\p{Cc}]*$/u;

export type TownLock = 'plus' | 'pro' | null;

export const DISTRICT_BY_KIND = Object.fromEntries(DISTRICTS.map((d) => [d.kind, d])) as Readonly<Record<FocusKind, DistrictDefinition>>;

export const BUILDING_NAMES = Object.fromEntries([
  ...DISTRICTS.map((d) => [d.buildingId, d.name]),
  ...SPECIAL_BUILDINGS.map((s) => [s.id, s.name]),
]) as Readonly<Record<BuildingId, string>>;

export interface TownTierLimits {
  readonly allDistricts: boolean;
  readonly maxLevel: number;
  readonly specials: boolean;
  readonly customName: boolean;
  readonly customLayout: boolean;
}

export const TOWN_TIER_LIMITS: Readonly<Record<PlanCode, TownTierLimits>> = {
  free: { allDistricts: false, maxLevel: 2, specials: false, customName: false, customLayout: false },
  plus: { allDistricts: true, maxLevel: 4, specials: false, customName: false, customLayout: false },
  pro: { allDistricts: true, maxLevel: MAX_BUILDING_LEVEL, specials: true, customName: true, customLayout: true },
};

export type TownFeature = 'name' | 'layout';

export const TOWN_UPGRADE_MESSAGES: Readonly<Record<TownFeature, string>> = {
  name: 'Poner nombre a tu pueblo está en Pro.',
  layout: 'Colocar los edificios a tu gusto está en Pro.',
};

export interface TownInputs {
  readonly minutesByKind: Readonly<Record<FocusKind, number>>;
  /** Estado de la última sesión cerrada de cada tipo (para el andamio). */
  readonly lastStatusByKind: Readonly<Partial<Record<FocusKind, 'finished' | 'abandoned'>>>;
  readonly focusDays: number;
  readonly frogsEaten: number;
  readonly habitCompletions: number;
}

export type TownLayout = Readonly<Partial<Record<BuildingId, number>>>;

export interface TownSettings {
  readonly name: string | null;
  readonly paperMode: boolean;
  /** 0 = domingo … 6 = sábado (como `Date#getDay`). */
  readonly restWeekday: number | null;
  readonly visitsEnabled: boolean;
  readonly baseDistrict: FocusKind | null;
  readonly baseDistrictChangedAt: string | null;
  readonly layout: TownLayout;
}

export const DEFAULT_TOWN_SETTINGS: TownSettings = {
  name: null,
  paperMode: false,
  restWeekday: null,
  /** Privacidad por defecto: sin fila de ajustes, nadie visita el pueblo hasta que se abra. */
  visitsEnabled: false,
  baseDistrict: null,
  baseDistrictChangedAt: null,
  layout: {},
};

export const EMPTY_TOWN_INPUTS: TownInputs = {
  minutesByKind: { lectura: 0, estudio: 0, trabajo: 0, creacion: 0, otro: 0 },
  lastStatusByKind: {},
  focusDays: 0,
  frogsEaten: 0,
  habitCompletions: 0,
};

// ---------------------------------------------------------------------------
// Niveles
// ---------------------------------------------------------------------------

/** Nivel real (0–5) que corresponde a unos minutos válidos acumulados. */
export function levelForMinutes(minutes: number): number {
  return LEVEL_THRESHOLD_MINUTES.filter((threshold) => minutes >= threshold).length;
}

/** Minutos necesarios para alcanzar `level` (0 → 0). */
export function minutesForLevel(level: number): number {
  if (level <= 0) return 0;
  return LEVEL_THRESHOLD_MINUTES[Math.min(level, MAX_BUILDING_LEVEL) - 1];
}

/** Umbral del siguiente nivel o `null` si ya está en el máximo. */
export function nextLevelMinutes(minutes: number): number | null {
  const level = levelForMinutes(minutes);
  return level >= MAX_BUILDING_LEVEL ? null : minutesForLevel(level + 1);
}

/** Progreso 0–1 dentro del nivel mostrado. Al tope del plan o del juego, 1. */
export function levelProgress(minutes: number, cap: number): number {
  const level = levelForMinutes(minutes);
  if (level >= cap) return FULL_PROGRESS;
  const from = minutesForLevel(level);
  const to = minutesForLevel(level + 1);
  return (minutes - from) / (to - from);
}

export function clampLevel(level: number, cap: number): number {
  return Math.max(0, Math.min(level, cap));
}

// ---------------------------------------------------------------------------
// Barrio de Base
// ---------------------------------------------------------------------------

/** Barrio de Base: el elegido o, si no hay elección, el que más minutos tiene (empate: orden fijo). */
export function resolveBaseDistrict(settings: TownSettings, minutesByKind: TownInputs['minutesByKind']): FocusKind {
  if (settings.baseDistrict) return settings.baseDistrict;
  return TOWN_KINDS.reduce<FocusKind>((best, kind) => (minutesByKind[kind] > minutesByKind[best] ? kind : best), TOWN_KINDS[0]);
}

/** Cuándo podrá volver a cambiar de barrio (ISO) o `null` si ya puede. */
export function baseDistrictChangeAvailableAt(settings: TownSettings, now: Date): string | null {
  if (!settings.baseDistrictChangedAt) return null;
  const available = new Date(settings.baseDistrictChangedAt).getTime() + BASE_DISTRICT_COOLDOWN_DAYS * MS_PER_DAY;
  return available > now.getTime() ? new Date(available).toISOString() : null;
}

function districtLock(kind: FocusKind, limits: TownTierLimits, baseDistrict: FocusKind): TownLock {
  return limits.allDistricts || kind === baseDistrict ? null : 'plus';
}

// ---------------------------------------------------------------------------
// Colocación
// ---------------------------------------------------------------------------

function isBuildingId(value: string): value is BuildingId {
  return (BUILDING_IDS as readonly string[]).includes(value);
}

function isSlotIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < BUILDING_SLOTS.length;
}

/** Lee el JSONB guardado sin fiarse de él: descarta claves y parcelas no válidas. */
export function parseLayout(value: unknown): TownLayout {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const layout: Partial<Record<BuildingId, number>> = {};
  for (const [key, slot] of Object.entries(value)) {
    if (isBuildingId(key) && isSlotIndex(slot)) layout[key] = slot;
  }
  return layout;
}

/**
 * Parcela final de cada edificio: primero las elegidas (sin repetir parcela),
 * luego la de serie si está libre y, si no, la primera libre.
 */
export function resolveLayout(custom: TownLayout): Readonly<Record<BuildingId, number>> {
  const taken = new Set<number>();
  const result: Partial<Record<BuildingId, number>> = {};
  for (const id of BUILDING_IDS) {
    const slot = custom[id];
    if (slot !== undefined && isSlotIndex(slot) && !taken.has(slot)) {
      result[id] = slot;
      taken.add(slot);
    }
  }
  for (const id of BUILDING_IDS) {
    if (result[id] !== undefined) continue;
    const preferred = DEFAULT_LAYOUT[id];
    const slot = taken.has(preferred) ? BUILDING_SLOTS.findIndex((_, i) => !taken.has(i)) : preferred;
    result[id] = slot;
    taken.add(slot);
  }
  return result as Record<BuildingId, number>;
}

/** Mueve un edificio a una parcela; si estaba ocupada, intercambia los dos. */
export function moveBuilding(current: Readonly<Record<BuildingId, number>>, id: BuildingId, slot: number): Record<BuildingId, number> {
  const next = { ...current };
  const occupant = BUILDING_IDS.find((other) => other !== id && current[other] === slot);
  if (occupant) next[occupant] = current[id];
  next[id] = slot;
  return next;
}

// ---------------------------------------------------------------------------
// Árboles (sapos) y detalles (hábitos)
// ---------------------------------------------------------------------------

export interface SceneTree {
  readonly spot: number;
  readonly stage: number;
}

/** Cada sapo comido planta un árbol; cuando no quedan huecos, los árboles crecen hasta ser un jardín. */
export function treesForFrogs(frogsEaten: number): readonly SceneTree[] {
  const spots = TREE_SPOTS.length;
  const planted = Math.min(Math.max(0, frogsEaten), spots);
  return Array.from({ length: planted }, (_, spot) => ({
    spot,
    stage: Math.min(MAX_TREE_STAGE, 1 + Math.floor((frogsEaten - 1 - spot) / spots)),
  }));
}

export interface SceneDetail {
  readonly id: string;
  readonly kind: HabitDetailKind;
  readonly label: string;
}

export function detailsForHabits(habitCompletions: number): readonly SceneDetail[] {
  return HABIT_DETAILS.filter((d) => habitCompletions >= d.threshold).map(({ id, kind, label }) => ({ id, kind, label }));
}

/** Siguiente detalle por llegar (informativo) o `null` si ya están todos. */
export function nextHabitDetail(habitCompletions: number): { readonly label: string; readonly threshold: number } | null {
  const next = HABIT_DETAILS.find((d) => habitCompletions < d.threshold);
  return next ? { label: next.label, threshold: next.threshold } : null;
}

// ---------------------------------------------------------------------------
// Derivación del pueblo
// ---------------------------------------------------------------------------

export interface DistrictView {
  readonly kind: FocusKind;
  readonly buildingId: DistrictBuildingId;
  readonly name: string;
  readonly districtName: string;
  readonly minutes: number;
  /** Nivel ganado con el tiempo real (se guarda aunque el plan no lo muestre). */
  readonly builtLevel: number;
  /** Nivel que se ve (0 si el barrio está bloqueado). */
  readonly level: number;
  readonly levelCap: number;
  readonly lock: TownLock;
  readonly hiddenLevels: boolean;
  readonly scaffolding: boolean;
  readonly levelName: string;
  readonly milestone: string | null;
  readonly nextLevelMinutes: number | null;
}

export interface SpecialView {
  readonly id: SpecialBuildingId;
  readonly name: string;
  readonly requirement: string;
  readonly milestone: string;
  readonly metric: SpecialMetric;
  readonly current: number;
  readonly threshold: number;
  readonly reached: boolean;
  readonly lock: TownLock;
}

export type SceneState = 'built' | 'empty' | 'foundation' | 'locked';

export interface SceneBuilding {
  readonly id: BuildingId;
  readonly slot: number;
  readonly level: number;
  readonly state: SceneState;
  readonly scaffolding: boolean;
  /** 0–1 dentro del nivel: ilumina ventanas a medida que se acerca el siguiente. */
  readonly progress: number;
  readonly lock: TownLock;
  readonly label: string;
}

export interface TownScene {
  readonly buildings: readonly SceneBuilding[];
  readonly trees: readonly SceneTree[];
  readonly details: readonly SceneDetail[];
}

export interface TownTotals {
  readonly minutes: number;
  readonly focusDays: number;
  readonly frogsEaten: number;
  readonly habitCompletions: number;
}

export interface TownSettingsView {
  readonly name: string | null;
  readonly paperMode: boolean;
  readonly restWeekday: number | null;
  readonly visitsEnabled: boolean;
  readonly baseDistrict: FocusKind;
  readonly baseDistrictChosen: boolean;
  readonly baseDistrictChangeAvailableAt: string | null;
  readonly layout: Readonly<Record<BuildingId, number>>;
}

export interface TownView {
  readonly name: string | null;
  readonly plan: PlanCode;
  readonly limits: TownTierLimits;
  readonly totals: TownTotals;
  readonly districts: readonly DistrictView[];
  readonly specials: readonly SpecialView[];
  readonly nextDetail: { readonly label: string; readonly threshold: number } | null;
  readonly scene: TownScene;
  readonly settings: TownSettingsView;
}

export interface DeriveTownInput {
  readonly inputs: TownInputs;
  readonly settings: TownSettings;
  readonly plan: PlanCode;
  readonly now: Date;
}

export function totalMinutes(minutesByKind: TownInputs['minutesByKind']): number {
  return TOWN_KINDS.reduce((sum, kind) => sum + minutesByKind[kind], 0);
}

interface DistrictContext {
  readonly inputs: TownInputs;
  readonly limits: TownTierLimits;
  readonly baseDistrict: FocusKind;
}

function deriveDistrict(def: DistrictDefinition, { inputs, limits, baseDistrict }: DistrictContext): DistrictView {
  const minutes = Math.max(0, inputs.minutesByKind[def.kind]);
  const builtLevel = levelForMinutes(minutes);
  const lock = districtLock(def.kind, limits, baseDistrict);
  const level = lock ? 0 : clampLevel(builtLevel, limits.maxLevel);
  return {
    kind: def.kind,
    buildingId: def.buildingId,
    name: def.name,
    districtName: def.districtName,
    minutes,
    builtLevel,
    level,
    levelCap: limits.maxLevel,
    lock,
    hiddenLevels: !lock && builtLevel > level,
    scaffolding: inputs.lastStatusByKind[def.kind] === 'abandoned',
    levelName: def.levelNames[level],
    milestone: def.milestones[level],
    nextLevelMinutes: nextLevelMinutes(minutes),
  };
}

function specialMetricValue(metric: SpecialMetric, inputs: TownInputs): number {
  if (metric === 'totalMinutes') return totalMinutes(inputs.minutesByKind);
  if (metric === 'frogsEaten') return inputs.frogsEaten;
  return inputs.focusDays;
}

function deriveSpecial(def: SpecialDefinition, inputs: TownInputs, limits: TownTierLimits): SpecialView {
  const current = Math.max(0, specialMetricValue(def.metric, inputs));
  return {
    id: def.id,
    name: def.name,
    requirement: def.requirement,
    milestone: def.milestone,
    metric: def.metric,
    current,
    threshold: def.threshold,
    reached: current >= def.threshold,
    lock: limits.specials ? null : 'pro',
  };
}

function districtState(d: DistrictView): SceneState {
  if (d.lock) return 'locked';
  if (d.level > 0) return 'built';
  return d.minutes > 0 ? 'foundation' : 'empty';
}

function districtLabel(d: DistrictView, state: SceneState): string {
  const scaffold = d.scaffolding ? ', con andamio' : '';
  if (state === 'locked') return `${d.name}: disponible en Plus`;
  if (state === 'empty') return `${d.name}: solar sin construir`;
  if (state === 'foundation') return `${d.name}: cimientos${scaffold}`;
  return `${d.name}, nivel ${d.level}: ${d.levelName}${scaffold}`;
}

function specialState(s: SpecialView): SceneState {
  if (s.lock) return 'locked';
  return s.reached ? 'built' : 'empty';
}

function specialLabel(s: SpecialView, state: SceneState): string {
  if (state === 'locked') return `${s.name}: edificio especial de Pro`;
  if (state === 'empty') return `${s.name}: aún no construido`;
  return s.name;
}

interface SceneInput {
  readonly districts: readonly DistrictView[];
  readonly specials: readonly SpecialView[];
  readonly layout: Readonly<Record<BuildingId, number>>;
  readonly inputs: TownInputs;
}

function buildScene({ districts, specials, layout, inputs }: SceneInput): TownScene {
  const districtBuildings = districts.map((d): SceneBuilding => {
    const state = districtState(d);
    return {
      id: d.buildingId,
      slot: layout[d.buildingId],
      level: d.level,
      state,
      scaffolding: d.scaffolding && !d.lock,
      progress: d.lock ? 0 : levelProgress(d.minutes, d.levelCap),
      lock: d.lock,
      label: districtLabel(d, state),
    };
  });
  const specialBuildings = specials.map((s): SceneBuilding => {
    const state = specialState(s);
    return {
      id: s.id,
      slot: layout[s.id],
      level: state === 'built' ? 1 : 0,
      state,
      scaffolding: false,
      progress: FULL_PROGRESS,
      lock: s.lock,
      label: specialLabel(s, state),
    };
  });
  return {
    buildings: [...districtBuildings, ...specialBuildings],
    trees: treesForFrogs(inputs.frogsEaten),
    details: detailsForHabits(inputs.habitCompletions),
  };
}

export function deriveTown({ inputs, settings, plan, now }: DeriveTownInput): TownView {
  const limits = TOWN_TIER_LIMITS[plan];
  const baseDistrict = resolveBaseDistrict(settings, inputs.minutesByKind);
  const layout = resolveLayout(settings.layout);
  const districts = DISTRICTS.map((def) => deriveDistrict(def, { inputs, limits, baseDistrict }));
  const specials = SPECIAL_BUILDINGS.map((def) => deriveSpecial(def, inputs, limits));
  return {
    name: settings.name,
    plan,
    limits,
    totals: {
      minutes: totalMinutes(inputs.minutesByKind),
      focusDays: inputs.focusDays,
      frogsEaten: inputs.frogsEaten,
      habitCompletions: inputs.habitCompletions,
    },
    districts,
    specials,
    nextDetail: nextHabitDetail(inputs.habitCompletions),
    scene: buildScene({ districts, specials, layout, inputs }),
    settings: {
      name: settings.name,
      paperMode: settings.paperMode,
      restWeekday: settings.restWeekday,
      visitsEnabled: settings.visitsEnabled,
      baseDistrict,
      baseDistrictChosen: settings.baseDistrict !== null,
      baseDistrictChangeAvailableAt: baseDistrictChangeAvailableAt(settings, now),
      layout,
    },
  };
}

// ---------------------------------------------------------------------------
// Visitas
// ---------------------------------------------------------------------------

export const UNKNOWN_USER_NAME = 'Usuario';

export interface UserNameFields {
  readonly name: string | null;
  readonly alias: string | null;
}

/** Igual que el perfil y los mensajes: el nombre, y el alias solo si no hay nombre. */
export function userDisplayName(user: UserNameFields | null | undefined): string {
  return user?.name?.trim() || user?.alias?.trim() || UNKNOWN_USER_NAME;
}

export interface VisitorTown {
  readonly ownerId: string;
  /** Nombre visible del dueño (como en su perfil y en los mensajes), no su código BSY. */
  readonly ownerName: string;
  readonly name: string | null;
  readonly scene: TownScene;
  readonly noteLeftToday: boolean;
}

export interface VisitorTownInput {
  readonly town: TownView;
  readonly ownerId: string;
  readonly ownerName: string;
  readonly noteLeftToday: boolean;
}

function visitorBuilding(b: SceneBuilding): SceneBuilding {
  if (b.state === 'locked') {
    return { ...b, state: 'empty', lock: null, level: 0, scaffolding: false, progress: 0, label: `${BUILDING_NAMES[b.id]}: solar` };
  }
  return { ...b, progress: b.state === 'built' ? FULL_PROGRESS : 0 };
}

const SPECIAL_IDS: readonly string[] = SPECIAL_BUILDINGS.map((s) => s.id);

/**
 * Lo que ve un amigo: edificios y niveles, sin minutos, sin plan, sin placas
 * ni ajustes. Los especiales solo aparecen si están construidos y visibles.
 */
export function toVisitorTown({ town, ownerId, ownerName, noteLeftToday }: VisitorTownInput): VisitorTown {
  const buildings = town.scene.buildings
    .filter((b) => !SPECIAL_IDS.includes(b.id) || b.state === 'built')
    .map(visitorBuilding);
  return {
    ownerId,
    ownerName,
    name: town.name,
    scene: { buildings, trees: town.scene.trees, details: town.scene.details },
    noteLeftToday,
  };
}

// ---------------------------------------------------------------------------
// Crecimiento tras una sesión
// ---------------------------------------------------------------------------

export interface TownGrowth {
  readonly visible: boolean;
  readonly buildingId: DistrictBuildingId;
  readonly name: string;
  readonly minutes: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly leveledUp: boolean;
  readonly levelName: string;
  readonly lock: TownLock;
}

export interface GrowthInput {
  readonly kind: FocusKind;
  readonly sessionMinutes: number;
  readonly inputs: TownInputs;
  readonly settings: TownSettings;
  readonly plan: PlanCode;
}

/** Qué ha crecido con una sesión terminada (niveles ya recortados por el plan). */
export function computeGrowth({ kind, sessionMinutes, inputs, settings, plan }: GrowthInput): TownGrowth {
  const def = DISTRICT_BY_KIND[kind];
  const limits = TOWN_TIER_LIMITS[plan];
  const lock = districtLock(kind, limits, resolveBaseDistrict(settings, inputs.minutesByKind));
  const after = Math.max(0, inputs.minutesByKind[kind]);
  const before = Math.max(0, after - sessionMinutes);
  const levelBefore = lock ? 0 : clampLevel(levelForMinutes(before), limits.maxLevel);
  const levelAfter = lock ? 0 : clampLevel(levelForMinutes(after), limits.maxLevel);
  return {
    visible: !settings.paperMode && sessionMinutes > 0,
    buildingId: def.buildingId,
    name: def.name,
    minutes: sessionMinutes,
    levelBefore,
    levelAfter,
    leveledUp: levelAfter > levelBefore,
    levelName: def.levelNames[levelAfter],
    lock,
  };
}

// ---------------------------------------------------------------------------
// Día de descanso
// ---------------------------------------------------------------------------

export const WEEKDAY_NAMES: readonly string[] = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function isRestDay(restWeekday: number | null, date: Date): boolean {
  return restWeekday !== null && date.getDay() === restWeekday;
}

// ---------------------------------------------------------------------------
// Validación (Zod)
// ---------------------------------------------------------------------------

export const townKindSchema = z.enum(TOWN_KINDS);

const layoutSchema = z
  .record(z.enum(BUILDING_IDS), z.number().int().min(0).max(BUILDING_SLOTS.length - 1))
  .refine((layout) => new Set(Object.values(layout)).size === Object.values(layout).length, {
    message: 'Dos edificios no pueden compartir parcela',
  });

const townNameSchema = z.string().trim().min(1).max(TOWN_NAME_MAX).regex(SINGLE_LINE);

export const townSettingsPatchSchema = z
  .object({
    paperMode: z.boolean().optional(),
    restWeekday: z.number().int().min(0).max(DAYS_PER_WEEK - 1).nullable().optional(),
    visitsEnabled: z.boolean().optional(),
    baseDistrict: townKindSchema.optional(),
    name: townNameSchema.nullable().optional(),
    layout: layoutSchema.optional(),
  })
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, { message: 'Nada que cambiar' });

export type TownSettingsPatch = z.infer<typeof townSettingsPatchSchema>;

export interface TownSettingsUpdate {
  readonly name?: string | null;
  readonly paperMode?: boolean;
  readonly restWeekday?: number | null;
  readonly visitsEnabled?: boolean;
  readonly baseDistrict?: FocusKind;
  readonly baseDistrictChangedAt?: string;
  readonly layout?: TownLayout;
}

export type SettingsUpdatePlan =
  | { readonly ok: true; readonly update: TownSettingsUpdate }
  | { readonly ok: false; readonly reason: 'upgrade'; readonly feature: TownFeature }
  | { readonly ok: false; readonly reason: 'cooldown'; readonly availableAt: string };

export interface PlanSettingsUpdateInput {
  readonly patch: TownSettingsPatch;
  readonly current: TownSettings;
  readonly plan: PlanCode;
  readonly now: Date;
}

function planBaseDistrict(
  { patch, current, plan, now }: PlanSettingsUpdateInput,
): SettingsUpdatePlan | Pick<TownSettingsUpdate, 'baseDistrict' | 'baseDistrictChangedAt'> {
  if (patch.baseDistrict === undefined || patch.baseDistrict === current.baseDistrict) return {};
  const availableAt = baseDistrictChangeAvailableAt(current, now);
  if (plan === 'free' && current.baseDistrict !== null && availableAt) {
    return { ok: false, reason: 'cooldown', availableAt };
  }
  return { baseDistrict: patch.baseDistrict, baseDistrictChangedAt: now.toISOString() };
}

/**
 * Traduce un PATCH validado a lo que se guarda, aplicando el plan: nombre y
 * colocación son de Pro (quitar el nombre siempre se puede) y en Base el
 * barrio elegido solo se cambia una vez cada BASE_DISTRICT_COOLDOWN_DAYS.
 */
export function planSettingsUpdate(input: PlanSettingsUpdateInput): SettingsUpdatePlan {
  const { patch, plan } = input;
  const limits = TOWN_TIER_LIMITS[plan];
  if (patch.name && !limits.customName) return { ok: false, reason: 'upgrade', feature: 'name' };
  if (patch.layout !== undefined && !limits.customLayout) return { ok: false, reason: 'upgrade', feature: 'layout' };
  const district = planBaseDistrict(input);
  if ('ok' in district) return district;
  return {
    ok: true,
    update: {
      name: patch.name,
      paperMode: patch.paperMode,
      restWeekday: patch.restWeekday,
      visitsEnabled: patch.visitsEnabled,
      layout: patch.layout,
      ...district,
    },
  };
}

export const visitNoteSchema = z
  .object({ body: z.string().trim().min(1).max(VISIT_NOTE_MAX).regex(SINGLE_LINE) })
  .strict();

export const plaquesQuerySchema = z.object({ kind: townKindSchema });
export const growthQuerySchema = z.object({ sessionId: z.string().uuid() });
export const townUserIdSchema = z.string().uuid();
