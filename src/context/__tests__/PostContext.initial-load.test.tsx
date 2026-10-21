import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

interface SessionState {
  data: { user: { id: string } } | null;
  status: 'loading' | 'authenticated' | 'unauthenticated';
}

interface QueryResult {
  readonly data: unknown[];
  readonly error: null;
}

const { entriesSelect, otherSelect, sessionState, likesGate } = vi.hoisted(() => ({
  entriesSelect: vi.fn(),
  otherSelect: vi.fn(),
  sessionState: { current: { data: null, status: 'loading' } as SessionState },
  likesGate: { current: null as Promise<void> | null },
}));

function makeQuery(result: QueryResult, gate: Promise<void> | null = null): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  for (const method of ['order', 'limit', 'eq', 'in', 'overrideTypes']) query[method] = () => query;
  query.then = (resolve: (value: QueryResult) => unknown) =>
    (gate ?? Promise.resolve()).then(() => result).then(resolve);
  return query;
}

vi.mock('@/lib/supabase', () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: {
      from: (table: string) => ({
        select: (columns: string) => {
          if (table === 'entries') return makeQuery(entriesSelect(columns));
          return makeQuery(otherSelect(table, columns), table === 'likes' ? likesGate.current : null);
        },
      }),
      channel: () => channel,
      removeChannel: () => Promise.resolve(),
    },
  };
});
vi.mock('next-auth/react', () => ({ useSession: () => sessionState.current }));
vi.mock('@/utils/user-helpers', () => ({
  getCurrentUserId: (session: { user?: { id?: string } } | null) => session?.user?.id ?? null,
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { PostProvider, usePostContext, formatFeedEntries, type EntryWithUser, type FeedEntryRow } from '../PostContext';

const wrapper = ({ children }: { children: ReactNode }) => <PostProvider>{children}</PostProvider>;

const publicRow: FeedEntryRow = {
  id: 'e1',
  user_id: 'u1',
  nombre: 'Ana',
  mensaje: 'Hola',
  fecha: '2026-10-20T10:00:00Z',
  franja: 'DIA',
  guest: false,
  is_private: false,
  users: { alias: 'ana', name: 'Ana', profile_photo_url: null },
};
const privateRow: FeedEntryRow = { ...publicRow, id: 'e2', user_id: 'me', is_private: true, users: { alias: 'me' } };

function setSession(next: SessionState): void {
  sessionState.current = next;
}

const ME = { data: { user: { id: 'me' } }, status: 'authenticated' } as const;

beforeEach(() => {
  vi.clearAllMocks();
  likesGate.current = null;
  entriesSelect.mockReturnValue({ data: [publicRow, privateRow], error: null });
  otherSelect.mockImplementation((table: string) => ({
    data: table === 'likes' ? [{ entry_id: 'e1' }, { entry_id: 'e1' }] : [],
    error: null,
  }));
});

describe('PostProvider initial load', () => {
  it('waits for the session before the first fetch, then fetches once', async () => {
    setSession({ data: null, status: 'loading' });
    const { result, rerender } = renderHook(() => usePostContext(), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(entriesSelect).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(true);

    setSession({ ...ME, data: { user: { id: 'me' } } });
    rerender();

    await waitFor(() => expect(result.current.entries).toHaveLength(2));
    expect(entriesSelect).toHaveBeenCalledTimes(1);
  });

  it('does not refetch when the session object is replaced for the same user', async () => {
    setSession({ ...ME, data: { user: { id: 'me' } } });
    const { result, rerender } = renderHook(() => usePostContext(), { wrapper });
    await waitFor(() => expect(result.current.entries).toHaveLength(2));

    setSession({ ...ME, data: { user: { id: 'me' } } });
    rerender();
    setSession({ data: { user: { id: 'me' } }, status: 'loading' });
    rerender();
    setSession({ ...ME, data: { user: { id: 'me' } } });
    rerender();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(entriesSelect).toHaveBeenCalledTimes(1);
  });

  it('revalidates on login without hiding the entries already shown', async () => {
    setSession({ data: null, status: 'unauthenticated' });
    const { result, rerender } = renderHook(() => usePostContext(), { wrapper });
    await waitFor(() => expect(result.current.entries.map((e) => e.id)).toEqual(['e1']));
    await waitFor(() => expect(result.current.entries[0].likes_count).toBe(2));

    const loadingStates: boolean[] = [];
    setSession({ ...ME, data: { user: { id: 'me' } } });
    rerender();
    loadingStates.push(result.current.loading);

    await waitFor(() => expect(result.current.entries.map((e) => e.id)).toEqual(['e1', 'e2']));
    loadingStates.push(result.current.loading);
    expect(loadingStates).toEqual([false, false]);
    expect(entriesSelect).toHaveBeenCalledTimes(2);
  });

  it('shows posts before the like counts arrive', async () => {
    let releaseLikes: () => void = () => {};
    likesGate.current = new Promise((resolve) => { releaseLikes = resolve; });
    setSession({ data: null, status: 'unauthenticated' });
    const { result } = renderHook(() => usePostContext(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0].likes_count).toBe(0);

    releaseLikes();
    await waitFor(() => expect(result.current.entries[0].likes_count).toBe(2));
  });
});

describe('formatFeedEntries', () => {
  const known: EntryWithUser = {
    ...publicRow,
    display_id: 'ana',
    display_name: 'Ana',
    likes_count: 7,
    user_has_liked: true,
    reposts_count: 3,
    user_has_reposted: false,
    has_objectives: true,
  };

  it('keeps counts already known for an entry', () => {
    const [entry] = formatFeedEntries([publicRow], [known]);
    expect(entry).toMatchObject({ likes_count: 7, user_has_liked: true, reposts_count: 3, user_has_reposted: false });
  });

  it('starts new entries at zero', () => {
    const [entry] = formatFeedEntries([publicRow], []);
    expect(entry).toMatchObject({ likes_count: 0, reposts_count: 0, has_objectives: true, profile_photo_url: null });
  });

  it('names authors and guests', () => {
    const rows: FeedEntryRow[] = [
      { ...publicRow, users: { alias: 'leo' } },
      { ...publicRow, id: 'g1', user_id: null, nombre: '  Invitada ', users: undefined, franja: 'NOCHE' },
      { ...publicRow, id: 'g2', user_id: null, nombre: '', users: undefined },
    ];
    const [author, guest, anonymous] = formatFeedEntries(rows, []);
    expect(author).toMatchObject({ display_id: 'leo', display_name: 'Usuario leo' });
    expect(guest).toMatchObject({ display_id: 'Invitada (Invitado)', display_name: 'Invitada', has_objectives: false });
    expect(anonymous).toMatchObject({ display_id: 'Anónimo (Invitado)', display_name: 'Anónimo' });
  });

  it('drops rows without id', () => {
    expect(formatFeedEntries([{ ...publicRow, id: '' }], [])).toEqual([]);
  });
});
