import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { HabitWizardData } from '@/components/habit-wizard/types';
import {
  HABIT_DRAFT_MAX_AGE_MS,
  clearHabitDraft,
  habitDraftKey,
  habitDraftToInitialData,
  readHabitDraft,
  saveHabitDraft,
} from '@/lib/habit-draft';

const OWNER = 'user-1';
const NOW = 1_800_000_000_000;

const WALK: HabitWizardData = {
  name: 'Caminar',
  description: '',
  trackingType: 'quantity',
  targetValue: 5000,
  unit: 'pasos',
  frequencyMode: 'specific_days',
  targetDays: [1, 3, 5],
  color: '#4A2E1B',
  icon: 'footprints',
  category: 'health',
  reminderTime: '08:00',
  ifThenCue: 'Después de comer',
  ifThenAction: 'Saldré a caminar',
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('habit draft storage', () => {
  it('saves and restores the wizard data per user', () => {
    expect(saveHabitDraft(OWNER, WALK, NOW)).toBe(true);
    expect(readHabitDraft(OWNER, NOW + 1000)).toEqual(WALK);
    expect(readHabitDraft('someone-else', NOW)).toBeNull();
  });

  it('clears a draft', () => {
    saveHabitDraft(OWNER, WALK, NOW);
    clearHabitDraft(OWNER);
    expect(window.localStorage.getItem(habitDraftKey(OWNER))).toBeNull();
  });

  it('drops an expired draft', () => {
    saveHabitDraft(OWNER, WALK, NOW);
    expect(readHabitDraft(OWNER, NOW + HABIT_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(window.localStorage.getItem(habitDraftKey(OWNER))).toBeNull();
  });

  it('drops corrupt or tampered storage', () => {
    window.localStorage.setItem(habitDraftKey(OWNER), '{not json');
    expect(readHabitDraft(OWNER, NOW)).toBeNull();
    expect(window.localStorage.getItem(habitDraftKey(OWNER))).toBeNull();

    window.localStorage.setItem(habitDraftKey(OWNER), JSON.stringify({ savedAt: NOW, data: { ...WALK, color: 'red' } }));
    expect(readHabitDraft(OWNER, NOW)).toBeNull();
  });

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(saveHabitDraft(OWNER, WALK, NOW)).toBe(false);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(readHabitDraft(OWNER, NOW)).toBeNull();

    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(() => clearHabitDraft(OWNER)).not.toThrow();
  });

  it('returns null when there is no window storage at all', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readHabitDraft(OWNER, NOW)).toBeNull();
    expect(saveHabitDraft(OWNER, WALK, NOW)).toBe(false);
  });
});

describe('habitDraftToInitialData', () => {
  it('maps the draft to the wizard initial data', () => {
    expect(habitDraftToInitialData(WALK)).toEqual({
      name: 'Caminar',
      description: null,
      tracking_type: 'quantity',
      target_value: 5000,
      unit: 'pasos',
      frequency_mode: 'specific_days',
      target_days: [1, 3, 5],
      weekly_target: null,
      color: '#4A2E1B',
      icon: 'footprints',
      category: 'health',
      reminder_time: '08:00',
      has_progression: false,
      if_then_cue: 'Después de comer',
      if_then_action: 'Saldré a caminar',
    });
  });

  it('keeps weekly targets, progression and optional fields empty', () => {
    const minimal: HabitWizardData = {
      name: 'Leer',
      description: 'Un rato',
      trackingType: 'binary',
      frequencyMode: 'weekly_count',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      weeklyTarget: 3,
      color: '#000000',
      hasProgression: true,
    };
    expect(habitDraftToInitialData(minimal)).toMatchObject({
      description: 'Un rato',
      target_value: null,
      unit: null,
      weekly_target: 3,
      icon: null,
      category: null,
      reminder_time: null,
      has_progression: true,
      if_then_cue: null,
      if_then_action: null,
    });
  });
});
