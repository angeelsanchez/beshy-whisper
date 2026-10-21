import { describe, expect, it } from 'vitest';
import { formatCountdown, remainingSeconds } from '../countdown';

describe('remainingSeconds', () => {
  it('rounds partial seconds up so the display never shows 0:00 early', () => {
    expect(remainingSeconds(120_000, 0)).toBe(120);
    expect(remainingSeconds(120_000, 100)).toBe(120);
    expect(remainingSeconds(120_000, 1_001)).toBe(119);
  });

  it('never goes below zero', () => {
    expect(remainingSeconds(1_000, 5_000)).toBe(0);
    expect(remainingSeconds(1_000, 1_000)).toBe(0);
  });
});

describe('formatCountdown', () => {
  it('formats minutes and zero-padded seconds', () => {
    expect(formatCountdown(120)).toBe('2:00');
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(9)).toBe('0:09');
    expect(formatCountdown(0)).toBe('0:00');
  });

  it('clamps negative and fractional input', () => {
    expect(formatCountdown(-3)).toBe('0:00');
    expect(formatCountdown(59.9)).toBe('0:59');
  });
});
