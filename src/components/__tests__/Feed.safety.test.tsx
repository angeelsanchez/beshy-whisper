import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { EntryWithUser } from '@/context/PostContext';

const { state, isHidden } = vi.hoisted(() => {
  const state = {
    entries: [] as EntryWithUser[],
    authenticated: true,
    hidden: new Set<string>(),
  };
  // Referencia estable, como el useCallback del hook real.
  const isHidden = (id: string | null | undefined): boolean => Boolean(id && state.hidden.has(id));
  return { state, isHidden };
});

vi.mock('@/context/PostContext', () => ({ usePostContext: () => ({ entries: state.entries, loading: false }) }));
vi.mock('@/hooks/useAuthSession', () => ({
  useAuthSession: () => ({ session: state.authenticated ? { user: { id: 'me' } } : null, isAuthenticated: state.authenticated }),
}));
vi.mock('@/utils/user-helpers', () => ({ getCurrentUserId: () => (state.authenticated ? 'me' : null) }));
vi.mock('@/hooks/useBlockedUsers', () => ({
  useBlockedUsers: () => ({ isHidden }),
}));
vi.mock('@/hooks/useActiveChallenge', () => ({ useActiveChallenge: () => ({ challenge: null }) }));
vi.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ abortSignal: () => Promise.resolve({ error: null }) }) }) },
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/LikeButton', () => ({ default: () => null }));
vi.mock('@/components/RepostButton', () => ({ default: () => null }));
vi.mock('@/components/ObjectivesList', () => ({ default: () => null }));
vi.mock('@/components/EntryHabitsDisplay', () => ({ default: () => null }));
vi.mock('@/components/FeedFilter', () => ({ default: () => null }));
vi.mock('@/components/NightReflectionCard', () => ({ default: () => null }));
vi.mock('@/components/UserSafetyActions', () => ({
  default: (props: { targetUserId: string; entryId?: string }) => (
    <span data-testid="safety">{`${props.targetUserId}:${props.entryId}`}</span>
  ),
}));

import Feed from '@/components/Feed';

function entry(id: string, userId: string | null, extra: Partial<EntryWithUser> & { hidden_at?: string | null } = {}): EntryWithUser {
  return {
    id,
    user_id: userId,
    nombre: 'n',
    mensaje: `mensaje ${id}`,
    fecha: '2026-10-20T10:00:00Z',
    ip: '',
    franja: 'SEMANA',
    guest: false,
    display_id: `@${id}`,
    display_name: `Autor ${id}`,
    likes_count: 0,
    reposts_count: 0,
    has_objectives: false,
    ...extra,
  } as EntryWithUser;
}

describe('Feed moderation', () => {
  beforeEach(() => {
    state.authenticated = true;
    state.hidden = new Set();
  });

  it('shows the safety menu only on other users’ whispers', () => {
    state.entries = [entry('e1', 'me'), entry('e2', 'other'), entry('e3', null, { guest: true })];
    render(<Feed />);
    const menus = screen.getAllByTestId('safety');
    expect(menus).toHaveLength(1);
    expect(menus[0].textContent).toBe('other:e2');
  });

  it('hides whispers from blocked users, reposts by blocked users and moderated whispers', () => {
    state.hidden = new Set(['blocked']);
    state.entries = [
      entry('e1', 'blocked'),
      entry('e2', 'other', { is_repost: true, reposted_by: { user_id: 'blocked', display_name: 'B', reposted_at: '' } }),
      entry('e3', 'other', { hidden_at: '2026-10-20T11:00:00Z' }),
      entry('e4', 'other'),
    ];
    render(<Feed />);
    expect(screen.queryByText('mensaje e1')).toBeNull();
    expect(screen.queryByText('mensaje e2')).toBeNull();
    expect(screen.queryByText('mensaje e3')).toBeNull();
    expect(screen.getByText('mensaje e4')).toBeTruthy();
  });

  it('no safety menu for guests', () => {
    state.authenticated = false;
    state.entries = [entry('e2', 'other')];
    render(<Feed />);
    expect(screen.queryByTestId('safety')).toBeNull();
  });
});
