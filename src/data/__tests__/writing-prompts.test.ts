import { describe, it, expect } from 'vitest';
import { getDayOfYear, getPromptOfTheDay, getPromptsForFranja } from '../writing-prompts';

describe('getPromptsForFranja', () => {
  it('returns 3 prompts by default', () => {
    const prompts = getPromptsForFranja('DIA');
    expect(prompts).toHaveLength(3);
  });

  it('returns the requested count', () => {
    const prompts = getPromptsForFranja('DIA', new Date(), 5);
    expect(prompts).toHaveLength(5);
  });

  it('returns DIA prompts for franja DIA', () => {
    const prompts = getPromptsForFranja('DIA');
    for (const p of prompts) {
      expect(p.franja).toBe('DIA');
    }
  });

  it('returns NOCHE prompts for franja NOCHE', () => {
    const prompts = getPromptsForFranja('NOCHE');
    for (const p of prompts) {
      expect(p.franja).toBe('NOCHE');
    }
  });

  it('returns same prompts for the same date', () => {
    const date = new Date(2026, 0, 15);
    const a = getPromptsForFranja('DIA', date);
    const b = getPromptsForFranja('DIA', date);
    expect(a).toEqual(b);
  });

  it('returns different prompts for different dates', () => {
    const day1 = new Date(2026, 0, 1);
    const day2 = new Date(2026, 0, 2);
    const a = getPromptsForFranja('DIA', day1);
    const b = getPromptsForFranja('DIA', day2);
    expect(a).not.toEqual(b);
  });

  it('every prompt has non-empty text', () => {
    const dia = getPromptsForFranja('DIA', new Date(), 12);
    const noche = getPromptsForFranja('NOCHE', new Date(), 12);
    for (const p of [...dia, ...noche]) {
      expect(p.text.length).toBeGreaterThan(0);
    }
  });

  it('wraps around when count exceeds available prompts', () => {
    const prompts = getPromptsForFranja('DIA', new Date(), 20);
    expect(prompts).toHaveLength(20);
  });
});

describe('getDayOfYear', () => {
  it('numbers January 1st as day 1 and December 31st as 365 in a common year', () => {
    expect(getDayOfYear(new Date(2026, 0, 1))).toBe(1);
    expect(getDayOfYear(new Date(2026, 11, 31))).toBe(365);
  });

  it('numbers December 31st as 366 in a leap year', () => {
    expect(getDayOfYear(new Date(2028, 11, 31))).toBe(366);
  });

  it('does not change within a day regardless of the time', () => {
    const base = getDayOfYear(new Date(2026, 2, 29, 0, 0, 0));
    expect(getDayOfYear(new Date(2026, 2, 29, 0, 30, 0))).toBe(base);
    expect(getDayOfYear(new Date(2026, 2, 29, 12, 0, 0))).toBe(base);
    expect(getDayOfYear(new Date(2026, 2, 29, 23, 59, 59))).toBe(base);
  });
});

describe('getPromptOfTheDay', () => {
  it('returns a prompt of the requested franja', () => {
    expect(getPromptOfTheDay('DIA').franja).toBe('DIA');
    expect(getPromptOfTheDay('NOCHE').franja).toBe('NOCHE');
  });

  it('is stable during the whole day', () => {
    const morning = getPromptOfTheDay('DIA', new Date(2026, 5, 15, 0, 5));
    const evening = getPromptOfTheDay('DIA', new Date(2026, 5, 15, 23, 55));
    expect(morning).toEqual(evening);
  });

  it('changes every day for a full year, per franja', () => {
    for (const franja of ['DIA', 'NOCHE'] as const) {
      for (let offset = 0; offset < 365; offset++) {
        const today = new Date(2026, 0, 1 + offset);
        const tomorrow = new Date(2026, 0, 2 + offset);
        expect(getPromptOfTheDay(franja, tomorrow).text).not.toBe(getPromptOfTheDay(franja, today).text);
      }
    }
  });

  it('matches the first prompt of getPromptsForFranja', () => {
    const date = new Date(2026, 8, 9);
    expect(getPromptOfTheDay('NOCHE', date)).toEqual(getPromptsForFranja('NOCHE', date)[0]);
  });
});
