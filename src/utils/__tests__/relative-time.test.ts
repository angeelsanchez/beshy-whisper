import { describe, it, expect } from 'vitest';
import { formatRelativeTime } from '../relative-time';

const NOW = new Date('2026-10-09T12:00:00Z');

const minutesAgo = (minutes: number): string =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();

describe('formatRelativeTime', () => {
  it('returns "ahora" under one minute and for future dates', () => {
    expect(formatRelativeTime(minutesAgo(0), NOW)).toBe('ahora');
    expect(formatRelativeTime(minutesAgo(-5), NOW)).toBe('ahora');
  });

  it('formats minutes', () => {
    expect(formatRelativeTime(minutesAgo(5), NOW)).toBe('hace 5 min');
    expect(formatRelativeTime(minutesAgo(59), NOW)).toBe('hace 59 min');
  });

  it('formats hours', () => {
    expect(formatRelativeTime(minutesAgo(60), NOW)).toBe('hace 1 h');
    expect(formatRelativeTime(minutesAgo(23 * 60 + 59), NOW)).toBe('hace 23 h');
  });

  it('formats days with singular and plural', () => {
    expect(formatRelativeTime(minutesAgo(24 * 60), NOW)).toBe('hace 1 día');
    expect(formatRelativeTime(minutesAgo(6 * 24 * 60), NOW)).toBe('hace 6 días');
  });

  it('falls back to a short date after a week', () => {
    expect(formatRelativeTime(minutesAgo(10 * 24 * 60), NOW)).toMatch(/\d{1,2}/);
    expect(formatRelativeTime(minutesAgo(10 * 24 * 60), NOW)).not.toMatch(/hace/);
  });
});
