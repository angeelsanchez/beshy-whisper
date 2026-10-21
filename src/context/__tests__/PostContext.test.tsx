import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const { entriesSelect, otherSelect, channelOn, mockLogger, inCalls } = vi.hoisted(() => ({
  inCalls: vi.fn(),
  entriesSelect: vi.fn(),
  otherSelect: vi.fn(),
  channelOn: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

interface QueryResult {
  readonly data: unknown[];
  readonly error: null;
}

function makeQuery(result: QueryResult): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  for (const method of ['order', 'limit', 'eq', 'overrideTypes']) query[method] = () => query;
  query.in = (...args: unknown[]) => {
    inCalls(...args);
    return query;
  };
  query.then = (resolve: (value: QueryResult) => unknown) => Promise.resolve(result).then(resolve);
  return query;
}

vi.mock('@/lib/supabase', () => {
  const channel = { on: (...args: unknown[]) => { channelOn(...args); return channel; }, subscribe: () => channel };
  return {
    supabase: {
      from: (table: string) => ({
        select: (columns: string) => {
          if (table === 'entries') return makeQuery(entriesSelect(columns));
          return makeQuery(otherSelect(table, columns));
        },
      }),
      channel: () => channel,
      removeChannel: () => Promise.resolve(),
    },
  };
});
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));
vi.mock('@/utils/user-helpers', () => ({ getCurrentUserId: () => null }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { PostProvider, usePostContext, type EntryWithUser } from '../PostContext';
import { ENTRY_WITH_AUTHOR_SELECT } from '@/lib/entry-columns';

const wrapper = ({ children }: { children: ReactNode }) => <PostProvider>{children}</PostProvider>;

const feedRow = {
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

describe('PostProvider entries reads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    entriesSelect.mockReturnValue({ data: [feedRow], error: null });
    otherSelect.mockReturnValue({ data: [], error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fetches the feed with an explicit column list that never includes ip', async () => {
    const { result } = renderHook(() => usePostContext(), { wrapper });
    await waitFor(() => expect(result.current.entries).toHaveLength(1));

    expect(entriesSelect).toHaveBeenCalledWith(ENTRY_WITH_AUTHOR_SELECT);
    const columns = String(entriesSelect.mock.calls[0][0]);
    expect(columns).not.toMatch(/\bip\b|\*/);
    expect(result.current.entries[0]).toMatchObject({ id: 'e1', display_id: 'ana', display_name: 'Ana' });
    expect(result.current.entries[0]).not.toHaveProperty('ip');
  });

  it('resolves the real id of a temporary post asking only for id', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderHook(() => usePostContext(), { wrapper });
    await waitFor(() => expect(result.current.entries).toHaveLength(1));
    entriesSelect.mockClear();
    entriesSelect.mockReturnValue({ data: [{ id: 'real-id' }], error: null });

    const tempPost: EntryWithUser = {
      id: 'temp-1',
      user_id: 'u1',
      nombre: 'Ana',
      mensaje: 'Nuevo',
      fecha: '2026-10-20T11:00:00Z',
      franja: 'DIA',
      guest: false,
      display_id: 'ana',
      display_name: 'Ana',
      likes_count: 0,
      reposts_count: 0,
      has_objectives: true,
    };
    act(() => result.current.addLocalPost(tempPost));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(entriesSelect).toHaveBeenCalledWith('id');
    await waitFor(() => expect(result.current.entries.some((e) => e.id === 'real-id')).toBe(true));
  });

  it('never asks likes or reposts about optimistic temp- ids (PostgREST answers 400)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderHook(() => usePostContext(), { wrapper });
    await waitFor(() => expect(result.current.entries).toHaveLength(1));
    entriesSelect.mockReturnValue({ data: [{ id: 'real-id' }], error: null });

    act(() => result.current.addLocalPost({
      id: 'temp-2',
      user_id: 'u1',
      nombre: 'Ana',
      mensaje: 'Otro',
      fecha: '2026-10-20T12:00:00Z',
      franja: 'DIA',
      guest: false,
      display_id: 'ana',
      display_name: 'Ana',
      likes_count: 0,
      reposts_count: 0,
      has_objectives: true,
    }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(inCalls).toHaveBeenCalled();
    for (const [, ids] of inCalls.mock.calls) {
      expect((ids as string[]).some((id) => id.startsWith('temp-'))).toBe(false);
    }
  });

  it('realtime entries handlers only read user_id and id from payloads', async () => {
    renderHook(() => usePostContext(), { wrapper });
    await waitFor(() => expect(entriesSelect).toHaveBeenCalled());

    const entryHandlers = channelOn.mock.calls.filter(([, filter]) => filter?.table === 'entries');
    expect(entryHandlers.map(([, filter]) => filter.event).sort()).toEqual(['DELETE', 'INSERT']);

    entriesSelect.mockClear();
    const insert = entryHandlers.find(([, filter]) => filter.event === 'INSERT')?.[2] as (p: { new: { user_id: string } }) => void;
    act(() => insert({ new: { user_id: 'someone-else' } }));
    await waitFor(() => expect(entriesSelect).toHaveBeenCalledTimes(1));
  });
});
