import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  ONBOARDING_PILLARS,
  ONBOARDING_PILLAR_CONFIG,
  getHintSequence,
  getPillarHref,
  isMissingOnboardingColumnError,
  isOnboardingExcludedPath,
  isOnboardingPillar,
  onboardingCompleteSchema,
  onboardingStorageKey,
  parseOnboardingState,
  readOnboardingState,
  resolveOnboardingHint,
  saveOnboardingState,
  shouldShowOnboarding,
  toLocalDateKey,
  type OnboardingState,
} from '../onboarding';

const COMPLETED_AT = '2026-10-21T09:00:00.000Z';
const DAY_MS = 86_400_000;
const STATE: OnboardingState = { completedAt: COMPLETED_AT, choice: 'write' };

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('pillars', () => {
  it('recognises only the four pillars', () => {
    for (const pillar of ONBOARDING_PILLARS) expect(isOnboardingPillar(pillar)).toBe(true);
    expect(isOnboardingPillar('town')).toBe(false);
    expect(isOnboardingPillar(3)).toBe(false);
  });

  it('routes every pillar to its existing page', () => {
    expect(getPillarHref('write')).toBe('/create');
    expect(getPillarHref('frog')).toBe('/sapo');
    expect(getPillarHref('focus')).toBe('/focus');
    expect(getPillarHref('habit')).toBe('/habits/new');
  });

  it('labels the pillars with the onboarding copy', () => {
    expect(ONBOARDING_PILLAR_CONFIG.write.label).toBe('Escribir mi primer whisper');
    expect(ONBOARDING_PILLAR_CONFIG.frog.label).toBe('Comerme mi sapo de hoy');
  });
});

describe('onboardingCompleteSchema', () => {
  it('accepts a pillar or null', () => {
    expect(onboardingCompleteSchema.safeParse({ choice: 'focus' }).success).toBe(true);
    expect(onboardingCompleteSchema.safeParse({ choice: null }).success).toBe(true);
  });

  it('rejects anything else', () => {
    expect(onboardingCompleteSchema.safeParse({ choice: 'admin' }).success).toBe(false);
    expect(onboardingCompleteSchema.safeParse({}).success).toBe(false);
  });
});

describe('local state', () => {
  it('scopes the key by user', () => {
    expect(onboardingStorageKey('u1')).toBe('beshy:onboarding:v1:u1');
  });

  it('parses valid state and rejects empty, malformed or invalid values', () => {
    expect(parseOnboardingState(JSON.stringify(STATE))).toEqual(STATE);
    expect(parseOnboardingState(null)).toBeNull();
    expect(parseOnboardingState('{not json')).toBeNull();
    expect(parseOnboardingState(JSON.stringify({ completedAt: 'yesterday', choice: 'write' }))).toBeNull();
  });

  it('round-trips through localStorage per user', () => {
    saveOnboardingState('u1', STATE);
    expect(readOnboardingState('u1')).toEqual(STATE);
    expect(readOnboardingState('u2')).toBeNull();
  });

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => saveOnboardingState('u1', STATE)).not.toThrow();
    expect(readOnboardingState('u1')).toBeNull();
  });
});

describe('shouldShowOnboarding', () => {
  it('never shows once this device completed it', () => {
    expect(shouldShowOnboarding({ serverNeedsOnboarding: true, localState: STATE })).toBe(false);
  });

  it('follows the server flag otherwise', () => {
    expect(shouldShowOnboarding({ serverNeedsOnboarding: true, localState: null })).toBe(true);
    expect(shouldShowOnboarding({ serverNeedsOnboarding: false, localState: null })).toBe(false);
  });

  it('falls back to the device when the server cannot tell', () => {
    expect(shouldShowOnboarding({ serverNeedsOnboarding: null, localState: null })).toBe(true);
  });
});

describe('isOnboardingExcludedPath', () => {
  it('excludes auth, legal, pricing, guest and admin routes', () => {
    expect(isOnboardingExcludedPath('/login')).toBe(true);
    expect(isOnboardingExcludedPath('/legal/privacidad')).toBe(true);
    expect(isOnboardingExcludedPath('/admin')).toBe(true);
  });

  it('allows app routes and unknown paths', () => {
    expect(isOnboardingExcludedPath('/feed')).toBe(false);
    expect(isOnboardingExcludedPath('/loginx')).toBe(false);
    expect(isOnboardingExcludedPath(null)).toBe(false);
  });
});

describe('hints', () => {
  it('suggests the three pillars the person did not pick', () => {
    expect(getHintSequence('frog')).toEqual(['write', 'focus', 'habit']);
    expect(getHintSequence(null)).toEqual(['write', 'frog', 'focus']);
  });

  it('formats local calendar days', () => {
    expect(toLocalDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('gives one hint per day during the first three days', () => {
    const start = new Date(COMPLETED_AT).getTime();
    expect(resolveOnboardingHint(STATE, new Date(start + 60_000))).toEqual({
      pillar: 'frog',
      text: ONBOARDING_PILLAR_CONFIG.frog.nextStep,
      href: '/sapo',
    });
    expect(resolveOnboardingHint(STATE, new Date(start + DAY_MS))?.pillar).toBe('focus');
    expect(resolveOnboardingHint(STATE, new Date(start + 2 * DAY_MS))?.pillar).toBe('habit');
    expect(resolveOnboardingHint(STATE, new Date(start + 3 * DAY_MS))).toBeNull();
  });

  it('shows nothing without state, before completion or on a dismissed day', () => {
    const now = new Date(new Date(COMPLETED_AT).getTime() + 60_000);
    expect(resolveOnboardingHint(null, now)).toBeNull();
    expect(resolveOnboardingHint(STATE, new Date(new Date(COMPLETED_AT).getTime() - 60_000))).toBeNull();
    expect(resolveOnboardingHint({ ...STATE, hintDismissedOn: toLocalDateKey(now) }, now)).toBeNull();
  });
});

describe('isMissingOnboardingColumnError', () => {
  it('detects missing-column errors from Postgres and PostgREST', () => {
    expect(isMissingOnboardingColumnError({ code: '42703', message: 'column does not exist' })).toBe(true);
    expect(isMissingOnboardingColumnError({ code: 'PGRST204', message: 'schema cache' })).toBe(true);
    expect(isMissingOnboardingColumnError({ message: "Could not find the 'onboarded_at' column" })).toBe(true);
    expect(isMissingOnboardingColumnError({ message: 'onboarding_choice missing' })).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isMissingOnboardingColumnError(null)).toBe(false);
    expect(isMissingOnboardingColumnError(undefined)).toBe(false);
    expect(isMissingOnboardingColumnError({ code: '500', message: null })).toBe(false);
    expect(isMissingOnboardingColumnError({ code: null, message: 'timeout' })).toBe(false);
  });
});
