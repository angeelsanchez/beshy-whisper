import { describe, it, expect } from 'vitest';
import {
  buildMemoryExcerpt,
  pickMemory,
  describeMemoryAge,
  memoryCutoffIso,
  MEMORY_MIN_AGE_DAYS,
} from '../memory-helpers';

const NOW = new Date('2026-09-23T12:00:00.000Z');

function daysAgoIso(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

describe('buildMemoryExcerpt', () => {
  it('collapses whitespace and keeps short texts intact', () => {
    expect(buildMemoryExcerpt('  hola\n\n mundo  ')).toBe('hola mundo');
  });

  it('cuts long texts at a word boundary with an ellipsis', () => {
    const excerpt = buildMemoryExcerpt('uno dos tres cuatro cinco', 12);
    expect(excerpt).toBe('uno dos tres…');
  });

  it('strips trailing punctuation before the ellipsis', () => {
    expect(buildMemoryExcerpt('hoy fue duro, pero bien', 14)).toBe('hoy fue duro…');
  });

  it('hard-cuts a single long word', () => {
    expect(buildMemoryExcerpt('supercalifragilistico', 5)).toBe('super…');
  });
});

describe('pickMemory', () => {
  it('returns null for no candidates', () => {
    expect(pickMemory([])).toBeNull();
  });

  it('picks by the random source and clamps to the last item', () => {
    expect(pickMemory(['a', 'b', 'c'], () => 0.5)).toBe('b');
    expect(pickMemory(['a', 'b'], () => 1)).toBe('b');
    expect(pickMemory(['a'])).toBe('a');
  });
});

describe('describeMemoryAge', () => {
  it('describes days, weeks, months and years in Spanish', () => {
    expect(describeMemoryAge(daysAgoIso(1), NOW)).toBe('hace 1 día');
    expect(describeMemoryAge(daysAgoIso(3), NOW)).toBe('hace 3 días');
    expect(describeMemoryAge(daysAgoIso(7), NOW)).toBe('hace 1 semana');
    expect(describeMemoryAge(daysAgoIso(20), NOW)).toBe('hace 2 semanas');
    expect(describeMemoryAge(daysAgoIso(40), NOW)).toBe('hace 1 mes');
    expect(describeMemoryAge(daysAgoIso(100), NOW)).toBe('hace 3 meses');
    expect(describeMemoryAge(daysAgoIso(400), NOW)).toBe('hace 1 año');
    expect(describeMemoryAge(daysAgoIso(800), NOW)).toBe('hace 2 años');
  });

  it('never goes negative for future dates', () => {
    expect(describeMemoryAge(daysAgoIso(-2), NOW)).toBe('hace 0 días');
  });
});

describe('memoryCutoffIso', () => {
  it('subtracts the minimum age', () => {
    expect(memoryCutoffIso(NOW)).toBe(daysAgoIso(MEMORY_MIN_AGE_DAYS));
    expect(memoryCutoffIso(NOW, 1)).toBe(daysAgoIso(1));
  });
});
