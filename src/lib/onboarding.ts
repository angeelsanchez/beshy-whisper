import { z } from 'zod';

export const ONBOARDING_PILLARS = ['write', 'frog', 'focus', 'habit'] as const;
export type OnboardingPillar = (typeof ONBOARDING_PILLARS)[number];

export interface OnboardingPillarConfig {
  readonly pillar: OnboardingPillar;
  readonly label: string;
  readonly href: string;
  readonly nextStep: string;
}

export const ONBOARDING_PILLAR_CONFIG: Readonly<Record<OnboardingPillar, OnboardingPillarConfig>> = {
  write: {
    pillar: 'write',
    label: 'Escribir mi primer whisper',
    href: '/create',
    nextStep: 'Escribe tu whisper de hoy, aunque sea una línea.',
  },
  frog: {
    pillar: 'frog',
    label: 'Comerme mi sapo de hoy',
    href: '/sapo',
    nextStep: 'Elige tu sapo de hoy: la tarea que más evitas.',
  },
  focus: {
    pillar: 'focus',
    label: 'Una sesión de foco',
    href: '/focus',
    nextStep: 'Prueba una sesión de foco corta.',
  },
  habit: {
    pillar: 'habit',
    label: 'Crear un hábito',
    href: '/habits/new',
    nextStep: 'Crea un hábito pequeño que quieras repetir.',
  },
};

export const ONBOARDING_STEP_COUNT = 3;
export const ONBOARDING_HINT_DAYS = 3;
export const ONBOARDING_STORAGE_PREFIX = 'beshy:onboarding:v1:';
/** The name step reloads the page about a second after saving; waiting avoids flashing the sheet. */
export const ONBOARDING_AFTER_NAME_DELAY_MS = 1500;
/** Routes where the sheet would interrupt something else (auth, legal text, pricing, guest mode). */
export const ONBOARDING_EXCLUDED_PATH_PREFIXES: readonly string[] = ['/login', '/legal', '/precios', '/guest', '/admin'];

const MS_PER_DAY = 86_400_000;
const POSTGRES_UNDEFINED_COLUMN = '42703';
const POSTGREST_UNKNOWN_COLUMN = 'PGRST204';

export const onboardingCompleteSchema = z.object({
  choice: z.enum(ONBOARDING_PILLARS).nullable(),
});
export type OnboardingCompleteInput = z.infer<typeof onboardingCompleteSchema>;

const onboardingStateSchema = z.object({
  completedAt: z.string().datetime(),
  choice: z.enum(ONBOARDING_PILLARS).nullable(),
  hintDismissedOn: z.string().optional(),
});
export type OnboardingState = z.infer<typeof onboardingStateSchema>;

export interface OnboardingHintData {
  readonly pillar: OnboardingPillar;
  readonly text: string;
  readonly href: string;
}

export function isOnboardingPillar(value: unknown): value is OnboardingPillar {
  return typeof value === 'string' && (ONBOARDING_PILLARS as readonly string[]).includes(value);
}

export function onboardingStorageKey(userId: string): string {
  return `${ONBOARDING_STORAGE_PREFIX}${userId}`;
}

export function parseOnboardingState(raw: string | null): OnboardingState | null {
  if (!raw) return null;
  try {
    const parsed = onboardingStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function readOnboardingState(userId: string): OnboardingState | null {
  try {
    return parseOnboardingState(window.localStorage.getItem(onboardingStorageKey(userId)));
  } catch {
    return null;
  }
}

export function saveOnboardingState(userId: string, state: OnboardingState): void {
  try {
    window.localStorage.setItem(onboardingStorageKey(userId), JSON.stringify(state));
  } catch {
    // Storage can be blocked (private mode, quota); the server flag still records completion.
  }
}

interface ShouldShowOnboardingInput {
  /** `true`/`false` from the server; `null` when the server cannot tell (column missing, network error). */
  readonly serverNeedsOnboarding: boolean | null;
  readonly localState: OnboardingState | null;
}

export function shouldShowOnboarding({ serverNeedsOnboarding, localState }: ShouldShowOnboardingInput): boolean {
  if (localState) return false;
  return serverNeedsOnboarding !== false;
}

export function isOnboardingExcludedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return ONBOARDING_EXCLUDED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function getPillarHref(pillar: OnboardingPillar): string {
  return ONBOARDING_PILLAR_CONFIG[pillar].href;
}

/** Pillars suggested on days 1–3 after onboarding: the ones the person did not pick, in a fixed order. */
export function getHintSequence(choice: OnboardingPillar | null): readonly OnboardingPillar[] {
  return ONBOARDING_PILLARS.filter((pillar) => pillar !== choice).slice(0, ONBOARDING_HINT_DAYS);
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function resolveOnboardingHint(state: OnboardingState | null, now: Date): OnboardingHintData | null {
  if (!state) return null;
  if (state.hintDismissedOn === toLocalDateKey(now)) return null;
  const elapsedMs = now.getTime() - new Date(state.completedAt).getTime();
  if (elapsedMs < 0) return null;
  const dayIndex = Math.floor(elapsedMs / MS_PER_DAY);
  const pillar = getHintSequence(state.choice)[dayIndex];
  if (!pillar) return null;
  const config = ONBOARDING_PILLAR_CONFIG[pillar];
  return { pillar, text: config.nextStep, href: config.href };
}

interface PostgrestLikeError {
  readonly code?: string | null;
  readonly message?: string | null;
}

/** The `onboarded_at` migration may not be applied yet: the app then falls back to localStorage. */
export function isMissingOnboardingColumnError(error: PostgrestLikeError | null | undefined): boolean {
  if (!error) return false;
  if (error.code === POSTGRES_UNDEFINED_COLUMN || error.code === POSTGREST_UNKNOWN_COLUMN) return true;
  const message = error.message ?? '';
  return message.includes('onboarded_at') || message.includes('onboarding_choice');
}
