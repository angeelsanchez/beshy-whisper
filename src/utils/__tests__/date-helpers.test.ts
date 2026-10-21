import { describe, it, expect, vi, afterEach } from 'vitest';
import { WEEK_STARTS_ON } from '@/lib/constants';
import {
  WEEKDAY_INITIALS,
  WEEKDAY_ORDER,
  daysSinceWeekStart,
  getStartOfWeek,
  getTodayDate,
  getWeekBounds,
  sortWeekdays,
} from '../date-helpers';

// 2026-10-19 is a Monday, 2026-10-25 a Sunday.
const MONDAY = new Date(2026, 9, 19, 9, 30);
const WEDNESDAY = new Date(2026, 9, 21, 23, 59);
const SUNDAY = new Date(2026, 9, 25, 12, 0);

afterEach(() => {
  vi.useRealTimers();
});

describe('week order (es-ES)', () => {
  it('starts on Monday', () => {
    expect(WEEK_STARTS_ON).toBe(1);
    expect(WEEKDAY_ORDER).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(WEEKDAY_ORDER.map((day) => WEEKDAY_INITIALS[day]).join(' ')).toBe('L M X J V S D');
  });

  it('counts days since Monday', () => {
    expect(daysSinceWeekStart(MONDAY)).toBe(0);
    expect(daysSinceWeekStart(WEDNESDAY)).toBe(2);
    expect(daysSinceWeekStart(SUNDAY)).toBe(6);
  });

  it('a Sunday belongs to the week that started the Monday before', () => {
    expect(getStartOfWeek(SUNDAY)).toEqual(new Date(2026, 9, 19));
    expect(getStartOfWeek(MONDAY)).toEqual(new Date(2026, 9, 19));
  });

  it('does not mutate its input', () => {
    const input = new Date(WEDNESDAY);
    getStartOfWeek(input);
    expect(input).toEqual(WEDNESDAY);
  });

  it('gives [Monday, next Monday) bounds', () => {
    expect(getWeekBounds(WEDNESDAY)).toEqual({ start: new Date(2026, 9, 19), end: new Date(2026, 9, 26) });
  });

  it('sorts weekday indexes Monday first, Sunday last', () => {
    expect(sortWeekdays([0, 3, 1, 6])).toEqual([1, 3, 6, 0]);
    expect(sortWeekdays([])).toEqual([]);
  });
});

describe('getTodayDate', () => {
  it('formats the local date as YYYY-MM-DD', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 5, 1, 0));
    expect(getTodayDate()).toBe('2026-01-05');
  });
});
