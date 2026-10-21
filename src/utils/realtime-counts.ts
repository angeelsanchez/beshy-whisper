export interface CountChange {
  readonly eventType: string;
  readonly newUserId?: string;
  readonly oldUserId?: string;
}

interface CountState {
  readonly count: number;
  readonly mine: boolean;
}

/**
 * Applies a realtime like/repost INSERT or DELETE to an entry's counter. Only the viewer's own
 * row may change `mine`: someone else liking the same whisper must not clear the viewer's like.
 */
export function applyCountChange(state: CountState, change: CountChange, currentUserId: string | null | undefined): CountState {
  const delta = change.eventType === 'INSERT' ? 1 : change.eventType === 'DELETE' ? -1 : 0;
  const isMineInsert = change.eventType === 'INSERT' && !!currentUserId && change.newUserId === currentUserId;
  const isMineDelete = change.eventType === 'DELETE' && !!currentUserId && change.oldUserId === currentUserId;
  return {
    count: Math.max(0, state.count + delta),
    mine: isMineDelete ? false : isMineInsert || state.mine,
  };
}
