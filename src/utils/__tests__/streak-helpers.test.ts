import { describe, it, expect } from 'vitest';
import {
  computeSilentStreak,
  buildActiveDateSet,
  getStreakGuidance,
  toLocalDateKey,
  BROKEN_STREAK_LOOKBACK_DAYS,
} from '../streak-helpers';

// Wednesday 2026-09-23, local noon
const NOW = new Date(2026, 8, 23, 12, 0, 0);

function daysAgo(n: number): string {
  const d = new Date(2026, 8, 23 - n, 12, 0, 0);
  return toLocalDateKey(d);
}

function set(...offsets: number[]): Set<string> {
  return new Set(offsets.map(daysAgo));
}

describe('toLocalDateKey', () => {
  it('pads month and day', () => {
    expect(toLocalDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('computeSilentStreak', () => {
  it('returns none for no activity', () => {
    expect(computeSilentStreak(new Set(), NOW)).toEqual({
      streak: 0, status: 'none', startDate: null, graceDates: [],
    });
  });

  it('counts consecutive days including today', () => {
    const result = computeSilentStreak(set(0, 1, 2), NOW);
    expect(result.streak).toBe(3);
    expect(result.status).toBe('active');
    expect(result.startDate).toBe(daysAgo(2));
    expect(result.graceDates).toEqual([]);
  });

  it('is independent of insertion order', () => {
    expect(computeSilentStreak(set(2, 1, 0), NOW).streak).toBe(3);
  });

  it('does not break when today is still pending', () => {
    const result = computeSilentStreak(set(1, 2), NOW);
    expect(result.streak).toBe(2);
    expect(result.status).toBe('active');
  });

  it('absorbs one missed day per week with a grace day', () => {
    // Wed 23 today, Tue 22 missed, Mon 21 and Sun 20 active
    const result = computeSilentStreak(set(0, 2, 3), NOW);
    expect(result.streak).toBe(3);
    expect(result.graceDates).toEqual([daysAgo(1)]);
    expect(result.status).toBe('active');
  });

  it('flags grace_used when yesterday was covered and today is still open', () => {
    const result = computeSilentStreak(set(2, 3), NOW);
    expect(result.streak).toBe(2);
    expect(result.status).toBe('grace_used');
  });

  it('breaks on a second missed day in the same week', () => {
    // Tue 22 and Mon 21 missed (same week) -> stops at Mon
    const result = computeSilentStreak(set(0, 3, 4), NOW);
    expect(result.streak).toBe(1);
    expect(result.graceDates).toEqual([]);
  });

  it('allows one grace per week across week boundaries', () => {
    // Mon 21 missed (week of 21), Sun 20 missed (week of 14) -> both covered
    const result = computeSilentStreak(set(0, 1, 4, 5), NOW);
    expect(result.streak).toBe(4);
    expect(result.graceDates).toEqual([daysAgo(2), daysAgo(3)]);
  });

  it('discards trailing grace days older than the streak start', () => {
    const result = computeSilentStreak(set(0), NOW);
    expect(result.streak).toBe(1);
    expect(result.graceDates).toEqual([]);
  });

  it('reports broken when recent activity exists but the streak reset', () => {
    const result = computeSilentStreak(set(5), NOW);
    expect(result.streak).toBe(0);
    expect(result.status).toBe('broken');
  });

  it('reports none when the last activity is too old', () => {
    const result = computeSilentStreak(set(BROKEN_STREAK_LOOKBACK_DAYS + 5), NOW);
    expect(result.status).toBe('none');
  });
});

describe('buildActiveDateSet', () => {
  it('maps ISO timestamps to local day keys and skips invalid ones', () => {
    const iso = new Date(2026, 8, 23, 9, 0, 0).toISOString();
    const result = buildActiveDateSet([iso, 'not-a-date']);
    expect([...result]).toEqual(['2026-09-23']);
  });
});

describe('getStreakGuidance', () => {
  it('returns repair copy for grace_used', () => {
    expect(getStreakGuidance({ streak: 3, status: 'grace_used', startDate: null, graceDates: [] }))
      .toContain('día de descanso');
  });

  it('returns fresh-start copy for broken', () => {
    expect(getStreakGuidance({ streak: 0, status: 'broken', startDate: null, graceDates: [] }))
      .toContain('nuevo capítulo');
  });

  it('returns null otherwise', () => {
    expect(getStreakGuidance({ streak: 3, status: 'active', startDate: null, graceDates: [] })).toBeNull();
    expect(getStreakGuidance({ streak: 0, status: 'none', startDate: null, graceDates: [] })).toBeNull();
  });
});
