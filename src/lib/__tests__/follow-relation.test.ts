import { describe, it, expect } from 'vitest';
import {
  FOLLOW_CHANGED_EVENT,
  NO_RELATION,
  parseFollowRelation,
  readFollowChangedTarget,
  relationFromVisitAccess,
} from '@/lib/follow-relation';

describe('relationFromVisitAccess', () => {
  it('allows everything when the town is open to a mutual friend', () => {
    expect(relationFromVisitAccess({ ok: true })).toEqual({ mutual: true, canMessage: true, canVisitTown: true });
  });

  it('a closed town still means mutual follow: messages yes, visit no', () => {
    expect(relationFromVisitAccess({ ok: false, reason: 'closed' })).toEqual({ mutual: true, canMessage: true, canVisitTown: false });
  });

  it('without mutual follow, with a block or for oneself nothing is offered', () => {
    for (const reason of ['not_mutual', 'not_found', 'self']) {
      expect(relationFromVisitAccess({ ok: false, reason })).toEqual(NO_RELATION);
    }
  });
});

describe('parseFollowRelation', () => {
  it('accepts the API shape only', () => {
    expect(parseFollowRelation({ mutual: true, canMessage: true, canVisitTown: false })).toEqual({ mutual: true, canMessage: true, canVisitTown: false });
    expect(parseFollowRelation({ mutual: 'yes' })).toBeNull();
    expect(parseFollowRelation(undefined)).toBeNull();
  });
});

describe('readFollowChangedTarget', () => {
  it('reads the target of a follow-changed event', () => {
    expect(readFollowChangedTarget(new CustomEvent(FOLLOW_CHANGED_EVENT, { detail: { targetUserId: 'u2' } }))).toBe('u2');
  });

  it('ignores malformed events', () => {
    expect(readFollowChangedTarget(new Event(FOLLOW_CHANGED_EVENT))).toBeNull();
    expect(readFollowChangedTarget(new CustomEvent(FOLLOW_CHANGED_EVENT, { detail: null }))).toBeNull();
    expect(readFollowChangedTarget(new CustomEvent(FOLLOW_CHANGED_EVENT, { detail: { targetUserId: 7 } }))).toBeNull();
  });
});
