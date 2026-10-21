import type { FocusKind } from '@/lib/focus-sessions';

/**
 * Datos del «Pueblo a tinta» (docs/PLAN_PRODUCTO_V2.md §2). Todo lo que se
 * dibuja sale de aquí más los datos reales del usuario: umbrales, nombres,
 * parcelas y detalles. Sin azar: mismos datos, mismo pueblo.
 */

const MINUTES_PER_HOUR = 60;

/** Horas válidas acumuladas para alcanzar cada nivel (1 h, 5 h, 15 h, 40 h, 100 h). */
export const LEVEL_THRESHOLD_HOURS: readonly number[] = [1, 5, 15, 40, 100];
export const LEVEL_THRESHOLD_MINUTES: readonly number[] = LEVEL_THRESHOLD_HOURS.map((h) => h * MINUTES_PER_HOUR);
export const MAX_BUILDING_LEVEL = LEVEL_THRESHOLD_MINUTES.length;

export const DISTRICT_BUILDING_IDS = ['biblioteca', 'escuela', 'taller', 'estudio_artista', 'plaza'] as const;
export type DistrictBuildingId = (typeof DISTRICT_BUILDING_IDS)[number];

export const SPECIAL_BUILDING_IDS = ['observatorio', 'faro', 'torre_reloj'] as const;
export type SpecialBuildingId = (typeof SPECIAL_BUILDING_IDS)[number];

export const BUILDING_IDS = [...DISTRICT_BUILDING_IDS, ...SPECIAL_BUILDING_IDS] as const;
export type BuildingId = DistrictBuildingId | SpecialBuildingId;

export interface DistrictDefinition {
  readonly kind: FocusKind;
  readonly buildingId: DistrictBuildingId;
  readonly name: string;
  readonly districtName: string;
  /** Índice = nivel (0 = solar). */
  readonly levelNames: readonly string[];
  /** Hito narrativo de cada nivel (índice = nivel; el 0 no tiene). */
  readonly milestones: readonly (string | null)[];
}

export const DISTRICTS: readonly DistrictDefinition[] = [
  {
    kind: 'lectura',
    buildingId: 'biblioteca',
    name: 'Biblioteca',
    districtName: 'Barrio de lectura',
    levelNames: ['Solar', 'Caseta de libros', 'Biblioteca', 'Biblioteca de dos plantas', 'Biblioteca con torre', 'Biblioteca con sala de lectura'],
    milestones: [
      null,
      'Tu primera hora leyendo: ya hay una caseta de libros.',
      'Cinco horas leyendo: la caseta se ha hecho biblioteca.',
      'Quince horas leyendo: la biblioteca tiene segunda planta.',
      'Cuarenta horas leyendo: una torre guarda los libros que más te han costado.',
      'Cien horas leyendo: tu biblioteca tiene sala de lectura y jardín.',
    ],
  },
  {
    kind: 'estudio',
    buildingId: 'escuela',
    name: 'Escuela',
    districtName: 'Barrio de estudio',
    levelNames: ['Solar', 'Aula al aire libre', 'Escuela', 'Escuela de dos plantas', 'Escuela con campanario', 'Escuela con patio'],
    milestones: [
      null,
      'Tu primera hora de estudio: un aula pequeña con su campana.',
      'Cinco horas estudiando: ya es una escuela.',
      'Quince horas estudiando: la escuela crece una planta.',
      'Cuarenta horas estudiando: el campanario se ve desde todo el pueblo.',
      'Cien horas estudiando: la escuela tiene patio y un árbol propio.',
    ],
  },
  {
    kind: 'trabajo',
    buildingId: 'taller',
    name: 'Taller',
    districtName: 'Barrio de trabajo',
    levelNames: ['Solar', 'Cobertizo', 'Taller', 'Taller grande', 'Taller con chimenea', 'Taller con nave'],
    milestones: [
      null,
      'Tu primera hora de trabajo profundo: un cobertizo con herramientas.',
      'Cinco horas de trabajo: el cobertizo es ya un taller.',
      'Quince horas de trabajo: el taller tiene tejado de dientes de sierra.',
      'Cuarenta horas de trabajo: una chimenea alta marca el barrio.',
      'Cien horas de trabajo: el taller tiene nave propia y grúa.',
    ],
  },
  {
    kind: 'creacion',
    buildingId: 'estudio_artista',
    name: 'Estudio de artista',
    districtName: 'Barrio de creación',
    levelNames: ['Solar', 'Cabaña', 'Estudio', 'Estudio con ventanal', 'Estudio con torreón', 'Estudio con pérgola'],
    milestones: [
      null,
      'Tu primera hora creando: una cabaña con mesa de trabajo.',
      'Cinco horas creando: la cabaña tiene claraboya.',
      'Quince horas creando: un ventanal al norte para la luz buena.',
      'Cuarenta horas creando: un torreón redondo para pensar.',
      'Cien horas creando: pérgola, jardín y un caballete fuera.',
    ],
  },
  {
    kind: 'otro',
    buildingId: 'plaza',
    name: 'Plaza',
    districtName: 'Plaza del pueblo',
    levelNames: ['Solar', 'Plaza empedrada', 'Plaza con bancos', 'Plaza con quiosco', 'Plaza arbolada', 'Plaza con monumento'],
    milestones: [
      null,
      'Tu primera hora de foco libre: la plaza ya está empedrada.',
      'Cinco horas: bancos y farolas en la plaza.',
      'Quince horas: un quiosco de música en el centro.',
      'Cuarenta horas: árboles alrededor de la plaza.',
      'Cien horas: un monumento a todo lo que has hecho sin mirar el móvil.',
    ],
  },
];

export type SpecialMetric = 'totalMinutes' | 'frogsEaten' | 'focusDays';

export interface SpecialDefinition {
  readonly id: SpecialBuildingId;
  readonly name: string;
  readonly requirement: string;
  readonly metric: SpecialMetric;
  readonly threshold: number;
  readonly milestone: string;
}

export const OBSERVATORY_MINUTES = 50 * MINUTES_PER_HOUR;
export const LIGHTHOUSE_FROGS = 100;
export const CLOCK_TOWER_DAYS = 30;

export const SPECIAL_BUILDINGS: readonly SpecialDefinition[] = [
  {
    id: 'observatorio',
    name: 'Observatorio',
    requirement: 'Tras 50 horas de foco en total',
    metric: 'totalMinutes',
    threshold: OBSERVATORY_MINUTES,
    milestone: 'Cincuenta horas de foco: un observatorio para mirar lejos.',
  },
  {
    id: 'faro',
    name: 'Faro',
    requirement: 'Tras 100 sapos comidos',
    metric: 'frogsEaten',
    threshold: LIGHTHOUSE_FROGS,
    milestone: 'Cien sapos comidos: un faro para los días difíciles.',
  },
  {
    id: 'torre_reloj',
    name: 'Torre del reloj',
    requirement: 'Tras 30 días distintos con foco (no hace falta seguidos)',
    metric: 'focusDays',
    threshold: CLOCK_TOWER_DAYS,
    milestone: 'Treinta días con foco: el pueblo tiene reloj propio.',
  },
];

/** Una parcela en la cuadrícula isométrica (fila, columna). */
export interface GridPoint {
  readonly r: number;
  readonly c: number;
}

export const TOWN_GRID_SIZE = 7;
export const ROAD_INDEX = 3;

/** Parcelas de edificio. La 0 es el cruce central. */
export const BUILDING_SLOTS: readonly GridPoint[] = [
  { r: 3, c: 3 },
  { r: 2, c: 2 },
  { r: 2, c: 4 },
  { r: 4, c: 2 },
  { r: 4, c: 4 },
  { r: 1, c: 1 },
  { r: 1, c: 5 },
  { r: 5, c: 1 },
  { r: 5, c: 5 },
];

export const DEFAULT_LAYOUT: Readonly<Record<BuildingId, number>> = {
  plaza: 0,
  biblioteca: 1,
  escuela: 2,
  taller: 3,
  estudio_artista: 4,
  observatorio: 5,
  torre_reloj: 6,
  faro: 7,
};

/** Huecos para árboles (coordenadas fraccionarias de la cuadrícula), en orden de plantación. */
export const TREE_SPOTS: readonly GridPoint[] = [
  { r: 0.45, c: 0.5 },
  { r: 6.5, c: 6.45 },
  { r: 0.5, c: 6.4 },
  { r: 6.4, c: 0.5 },
  { r: 0.3, c: 1.5 },
  { r: 5.6, c: 6.55 },
  { r: 1.5, c: 6.6 },
  { r: 6.6, c: 1.4 },
  { r: 1.6, c: 0.35 },
  { r: 6.55, c: 5.5 },
  { r: 0.35, c: 5.4 },
  { r: 5.5, c: 0.3 },
  { r: 0.6, c: 2.5 },
  { r: 4.5, c: 6.6 },
  { r: 2.5, c: 6.55 },
  { r: 6.55, c: 2.5 },
  { r: 2.45, c: 0.55 },
  { r: 6.5, c: 4.5 },
  { r: 0.5, c: 4.55 },
  { r: 4.55, c: 0.5 },
  { r: 0.15, c: 0.85 },
  { r: 6.75, c: 6.15 },
  { r: 0.2, c: 6.7 },
  { r: 6.7, c: 0.2 },
];

export const MAX_TREE_STAGE = 3;

export type HabitDetailKind = 'banco' | 'farola' | 'huerto' | 'fuente' | 'pozo' | 'colmena';

export interface HabitDetailDefinition {
  readonly id: string;
  readonly kind: HabitDetailKind;
  readonly label: string;
  /** Hábitos cumplidos (registros) necesarios. */
  readonly threshold: number;
  readonly spot: GridPoint;
}

export const HABIT_DETAILS: readonly HabitDetailDefinition[] = [
  { id: 'banco-1', kind: 'banco', label: 'Un banco junto al camino', threshold: 1, spot: { r: 2.7, c: 1.5 } },
  { id: 'farola-1', kind: 'farola', label: 'Una farola en la calle mayor', threshold: 7, spot: { r: 2.88, c: 1.88 } },
  { id: 'farola-2', kind: 'farola', label: 'Otra farola en la calle mayor', threshold: 14, spot: { r: 4.12, c: 5.12 } },
  { id: 'huerto-1', kind: 'huerto', label: 'Un huerto', threshold: 21, spot: { r: 1.5, c: 4.5 } },
  { id: 'fuente-1', kind: 'fuente', label: 'Una fuente', threshold: 30, spot: { r: 5.5, c: 2.5 } },
  { id: 'farola-3', kind: 'farola', label: 'Una farola junto al cruce', threshold: 45, spot: { r: 1.88, c: 2.88 } },
  { id: 'huerto-2', kind: 'huerto', label: 'Un segundo huerto', threshold: 66, spot: { r: 4.55, c: 5.55 } },
  { id: 'pozo-1', kind: 'pozo', label: 'Un pozo', threshold: 90, spot: { r: 5.5, c: 4.5 } },
  { id: 'banco-2', kind: 'banco', label: 'Un banco a la sombra', threshold: 120, spot: { r: 4.5, c: 1.35 } },
  { id: 'colmena-1', kind: 'colmena', label: 'Unas colmenas', threshold: 180, spot: { r: 2.45, c: 5.5 } },
  { id: 'farola-4', kind: 'farola', label: 'Una farola en la calle nueva', threshold: 250, spot: { r: 2.88, c: 5.12 } },
  { id: 'huerto-3', kind: 'huerto', label: 'Un huerto grande', threshold: 365, spot: { r: 1.45, c: 2.4 } },
];

/** Buzón de visitas: siempre está, junto al cruce. */
export const MAILBOX_SPOT: GridPoint = { r: 4.15, c: 1.9 };

// ---------------------------------------------------------------------------
// Piezas (una por sesión, como un árbol de Forest)
// ---------------------------------------------------------------------------

export const PIECE_SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;
export type PieceSize = (typeof PIECE_SIZES)[number];

/** Minutos de la sesión desde los que la pieza tiene cada tamaño (XS < 15, S 15–24, M 25–49, L 50–89, XL 90+). */
export const PIECE_SIZE_MIN_MINUTES: Readonly<Record<PieceSize, number>> = { XS: 0, S: 15, M: 25, L: 50, XL: 90 };

/** Por debajo de un minuto la sesión no deja pieza (tampoco suma al edificio). */
export const PIECE_MIN_MINUTES = 1;

export const PIECE_PHASE_IDS = ['cimientos', 'muros', 'tejado', 'ventanas', 'detalles'] as const;
export type PiecePhaseId = (typeof PIECE_PHASE_IDS)[number];

export interface PiecePhaseDefinition {
  readonly id: PiecePhaseId;
  readonly name: string;
  readonly fromMinutes: number;
}

/**
 * Fases de obra mientras dura la sesión. Ventanas llegan con la talla S y los
 * detalles con la M: a los 25 min la pieza mediana está terminada; si la
 * sesión sigue (libre o más larga), la pieza crece a L y XL ya completa.
 */
export const PIECE_PHASES: readonly PiecePhaseDefinition[] = [
  { id: 'cimientos', name: 'Cimientos', fromMinutes: 0 },
  { id: 'muros', name: 'Muros', fromMinutes: 5 },
  { id: 'tejado', name: 'Tejado', fromMinutes: 10 },
  { id: 'ventanas', name: 'Ventanas y puerta', fromMinutes: PIECE_SIZE_MIN_MINUTES.S },
  { id: 'detalles', name: 'Detalles', fromMinutes: PIECE_SIZE_MIN_MINUTES.M },
];

export type Gender = 'm' | 'f';

export interface PieceTypeDefinition {
  /** En minúscula, para componer frases («una casa de lectura mediana»). */
  readonly name: string;
  readonly article: 'un' | 'una';
  readonly gender: Gender;
}

/** Un único tipo de pieza por barrio: siempre la misma silueta, de distinto tamaño. */
export const PIECE_TYPES: Readonly<Record<DistrictBuildingId, PieceTypeDefinition>> = {
  biblioteca: { name: 'casa de lectura', article: 'una', gender: 'f' },
  escuela: { name: 'aula', article: 'un', gender: 'f' },
  taller: { name: 'caseta de herramientas', article: 'una', gender: 'f' },
  estudio_artista: { name: 'atelier', article: 'un', gender: 'm' },
  plaza: { name: 'quiosco', article: 'un', gender: 'm' },
};

export const PIECE_SIZE_ADJECTIVES: Readonly<Record<PieceSize, Readonly<Record<Gender, string>>>> = {
  XS: { m: 'diminuto', f: 'diminuta' },
  S: { m: 'pequeño', f: 'pequeña' },
  M: { m: 'mediano', f: 'mediana' },
  L: { m: 'grande', f: 'grande' },
  XL: { m: 'enorme', f: 'enorme' },
};

/** Piezas que se dibujan una a una por barrio; las anteriores se agrupan en una manzana. */
export const PIECES_SHOWN_PER_DISTRICT = 24;

/** Cada casilla libre del mapa se divide en N×N parcelas de pieza. */
export const PIECE_SUBDIVISIONS = 3;

/** Distancia mínima (en casillas) entre una parcela de pieza y un árbol, detalle o el buzón. */
export const PIECE_DECOR_CLEARANCE = 0.3;

/** Casas de la manzana según cuántas piezas antiguas guarda (desde N piezas, tantas casas). */
export const MANZANA_TIERS: readonly { readonly fromPieces: number; readonly houses: number }[] = [
  { fromPieces: 1, houses: 2 },
  { fromPieces: 10, houses: 3 },
  { fromPieces: 40, houses: 4 },
  { fromPieces: 100, houses: 5 },
];
