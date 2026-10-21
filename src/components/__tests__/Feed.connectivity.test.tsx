import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import type { EntryWithUser } from '@/context/PostContext';

const { state, mockLogger, mockSelect, isHidden } = vi.hoisted(() => ({
  state: { entries: [] as EntryWithUser[], result: { error: null } as unknown, throws: null as unknown },
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  mockSelect: vi.fn(),
  // Stable reference, like the hook's useCallback: a new function per render loops the Feed effects.
  isHidden: (): boolean => false,
}));

vi.mock('@/context/PostContext', () => ({ usePostContext: () => ({ entries: state.entries, loading: false }) }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => ({ session: { user: { id: 'me' } }, isAuthenticated: true }) }));
vi.mock('@/utils/user-helpers', () => ({ getCurrentUserId: () => 'me' }));
vi.mock('@/hooks/useBlockedUsers', () => ({ useBlockedUsers: () => ({ isHidden }) }));
vi.mock('@/hooks/useActiveChallenge', () => ({ useActiveChallenge: () => ({ challenge: null }) }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: (columns: string, options: unknown) => {
        mockSelect(table, columns, options);
        return {
          abortSignal: () => (state.throws ? Promise.reject(state.throws) : Promise.resolve(state.result)),
        };
      },
    }),
  },
}));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/components/LikeButton', () => ({ default: () => null }));
vi.mock('@/components/RepostButton', () => ({ default: () => null }));
vi.mock('@/components/ObjectivesList', () => ({ default: () => null }));
vi.mock('@/components/EntryHabitsDisplay', () => ({ default: () => null }));
vi.mock('@/components/FeedFilter', () => ({ default: () => null }));
vi.mock('@/components/NightReflectionCard', () => ({ default: () => null }));
vi.mock('@/components/UserSafetyActions', () => ({ default: () => null }));

import Feed from '@/components/Feed';

function entry(id: string): EntryWithUser {
  return {
    id,
    user_id: 'me',
    nombre: 'n',
    mensaje: `mensaje ${id}`,
    fecha: '2026-10-20T10:00:00Z',
    ip: '',
    franja: 'SEMANA',
    guest: false,
    display_id: '@me',
    display_name: 'Yo',
    likes_count: 0,
    reposts_count: 0,
    has_objectives: false,
  } as EntryWithUser;
}

describe('Feed connectivity check', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.entries = [];
    state.result = { error: null };
    state.throws = null;
  });

  it('pings a readable column, never the RLS-refused select("count")', async () => {
    render(<Feed />);
    await waitFor(() => expect(mockSelect).toHaveBeenCalled());
    expect(mockSelect).toHaveBeenCalledWith('entries', 'id', { count: 'exact', head: true });
  });

  it('does not report an RLS refusal to Sentry as a database outage', async () => {
    state.result = { error: { message: 'permission denied for table entries', code: '42501' } };
    render(<Feed />);
    await waitFor(() => expect(mockSelect).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockLogger.error).not.toHaveBeenCalled();
  });

  it('reports a real network failure once', async () => {
    state.result = { error: { message: 'TypeError: Failed to fetch', code: '' } };
    render(<Feed />);
    await waitFor(() => expect(mockLogger.error).toHaveBeenCalledWith('Feed connectivity check failed', { detail: 'TypeError: Failed to fetch' }));
  });

  it('reports a thrown network failure but not other throws', async () => {
    state.throws = new TypeError('Failed to fetch');
    const { unmount } = render(<Feed />);
    await waitFor(() => expect(mockLogger.error).toHaveBeenCalledTimes(1));
    unmount();

    state.throws = new Error('something else');
    render(<Feed />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
  });

  it('never renders optimistic temp- entries', () => {
    state.entries = [entry('temp-123'), entry('real-1')];
    render(<Feed />);
    expect(screen.queryByText('mensaje temp-123')).not.toBeInTheDocument();
    expect(screen.getByText('mensaje real-1')).toBeInTheDocument();
  });
});
