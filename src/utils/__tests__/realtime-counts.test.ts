import { describe, it, expect } from 'vitest';
import { applyCountChange } from '../realtime-counts';

const ME = 'me';

describe('applyCountChange', () => {
  it('counts my insert and marks it as mine', () => {
    expect(applyCountChange({ count: 0, mine: false }, { eventType: 'INSERT', newUserId: ME }, ME)).toEqual({ count: 1, mine: true });
  });

  it("keeps my like when someone else likes the same whisper", () => {
    expect(applyCountChange({ count: 1, mine: true }, { eventType: 'INSERT', newUserId: 'other' }, ME)).toEqual({ count: 2, mine: true });
  });

  it("keeps my like when someone else removes theirs", () => {
    expect(applyCountChange({ count: 2, mine: true }, { eventType: 'DELETE', oldUserId: 'other' }, ME)).toEqual({ count: 1, mine: true });
  });

  it('clears mine when I remove my like and never goes below zero', () => {
    expect(applyCountChange({ count: 0, mine: true }, { eventType: 'DELETE', oldUserId: ME }, ME)).toEqual({ count: 0, mine: false });
  });

  it('ignores unknown events and anonymous viewers', () => {
    expect(applyCountChange({ count: 3, mine: false }, { eventType: 'UPDATE' }, null)).toEqual({ count: 3, mine: false });
    expect(applyCountChange({ count: 3, mine: false }, { eventType: 'INSERT', newUserId: undefined }, null)).toEqual({ count: 4, mine: false });
  });
});
