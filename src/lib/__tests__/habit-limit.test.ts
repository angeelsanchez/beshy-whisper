import { describe, it, expect } from 'vitest';
import {
  getHabitLimitMessage,
  getHabitLimitTitle,
  isHabitLimitReached,
  parseHabitLimitStatus,
  toLimitMax,
} from '@/lib/habit-limit';

describe('parseHabitLimitStatus', () => {
  it('accepts a capped and an unlimited plan', () => {
    expect(parseHabitLimitStatus({ active: 3, max: 3 })).toEqual({ active: 3, max: 3 });
    expect(parseHabitLimitStatus({ active: 12, max: null })).toEqual({ active: 12, max: null });
  });

  it('rejects anything else', () => {
    expect(parseHabitLimitStatus({ active: -1, max: 3 })).toBeNull();
    expect(parseHabitLimitStatus({ active: 1 })).toBeNull();
    expect(parseHabitLimitStatus(null)).toBeNull();
  });
});

describe('isHabitLimitReached', () => {
  it('is reached at the cap', () => {
    expect(isHabitLimitReached({ active: 3, max: 3 })).toBe(true);
    expect(isHabitLimitReached({ active: 2, max: 3 })).toBe(false);
  });

  it('prefers the live count when given', () => {
    expect(isHabitLimitReached({ active: 2, max: 3 }, 3)).toBe(true);
    expect(isHabitLimitReached({ active: 3, max: 3 }, 2)).toBe(false);
  });

  it('never blocks without a status or without a cap', () => {
    expect(isHabitLimitReached(null, 99)).toBe(false);
    expect(isHabitLimitReached({ active: 40, max: null })).toBe(false);
  });
});

describe('copy', () => {
  it('says what happened, with the number', () => {
    expect(getHabitLimitTitle(3)).toBe('Has llegado a 3 hábitos activos');
    expect(getHabitLimitTitle(1)).toBe('Has llegado a 1 hábito activo');
    expect(getHabitLimitTitle(null)).toBe('Has llegado al límite de hábitos activos');
  });

  it('offers archiving or upgrading', () => {
    expect(getHabitLimitMessage(3)).toBe('Tu plan permite 3 hábitos activos. Archiva uno o mejora tu plan para crear otro.');
    expect(getHabitLimitMessage(1)).toContain('1 hábito activo.');
    expect(getHabitLimitMessage(null)).toBe('Tu plan no admite más hábitos activos. Archiva uno o mejora tu plan para crear otro.');
  });
});

describe('toLimitMax', () => {
  it('serialises an unlimited plan as null', () => {
    expect(toLimitMax(Number.POSITIVE_INFINITY)).toBeNull();
    expect(toLimitMax(10)).toBe(10);
  });
});
