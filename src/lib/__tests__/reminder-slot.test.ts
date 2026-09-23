import { describe, it, expect } from 'vitest';
import {
  isReminderSlot,
  resolveReminderSlot,
  isInReminderSlot,
  buildDailyReminderCopy,
  DEFAULT_REMINDER_SLOT,
  REMINDER_SLOT_CONFIG,
} from '../reminder-slot';

describe('reminder-slot', () => {
  it('recognises valid slots only', () => {
    expect(isReminderSlot('morning')).toBe(true);
    expect(isReminderSlot('midnight')).toBe(false);
    expect(isReminderSlot(3)).toBe(false);
  });

  it('resolves unknown values to the default slot', () => {
    expect(resolveReminderSlot('afternoon')).toBe('afternoon');
    expect(resolveReminderSlot(null)).toBe(DEFAULT_REMINDER_SLOT);
  });

  it('checks the slot window boundaries', () => {
    const { start, end } = REMINDER_SLOT_CONFIG.night;
    expect(isInReminderSlot('night', start)).toBe(true);
    expect(isInReminderSlot('night', end - 1)).toBe(true);
    expect(isInReminderSlot('night', end)).toBe(false);
    expect(isInReminderSlot('night', start - 1)).toBe(false);
  });

  it('builds day and night copy without loss framing', () => {
    const day = buildDailyReminderCopy('morning', 'active');
    const night = buildDailyReminderCopy('night', 'none');
    expect(day.title).toContain('hoy');
    expect(night.title).toContain('noche');
    for (const copy of [day, night]) {
      expect(copy.body).not.toMatch(/perder|cuidado|racha de/i);
    }
  });

  it('adds a gentle grace-day note when yesterday was a rest day', () => {
    const copy = buildDailyReminderCopy('afternoon', 'grace_used');
    expect(copy.body).toContain('día de descanso');
  });
});
