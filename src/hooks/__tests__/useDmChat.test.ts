import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

type InsertHandler = (payload: { new: Record<string, unknown> }) => void;

const { realtime, mockRemoveChannel, mockWarn } = vi.hoisted(() => ({
  realtime: { handler: null as InsertHandler | null, filter: '' },
  mockRemoveChannel: vi.fn(),
  mockWarn: vi.fn(),
}));

vi.mock('@/lib/supabase', () => {
  const channel = {
    on: (_event: string, opts: { filter: string }, handler: InsertHandler) => {
      realtime.handler = handler;
      realtime.filter = opts.filter;
      return channel;
    },
    subscribe: () => channel,
  };
  return { supabase: { channel: () => channel, removeChannel: mockRemoveChannel } };
});
vi.mock('@/lib/logger', () => ({ logger: { warn: mockWarn, error: vi.fn(), info: vi.fn() } }));

import { useDmChat } from '../useDmChat';

const CONV = '11111111-1111-4111-8111-111111111111';
const ME = 'me-id';
const OTHER = 'other-id';
const currentUser = { name: 'Yo', alias: 'yo', profilePhotoUrl: null };
const otherUser = { id: OTHER, name: 'Otra', alias: 'otra', profile_photo_url: null };

const dm = (id: string, sender: string, content: string, created_at: string) => ({
  id,
  conversation_id: CONV,
  sender_id: sender,
  content,
  read_at: null,
  created_at,
  sender_name: sender === ME ? 'Yo' : 'Otra',
  sender_alias: null,
  sender_profile_photo_url: null,
});

const jsonResponse = (body: unknown, ok = true): Response =>
  ({ ok, json: async () => body }) as unknown as Response;

const fire = (row: Record<string, unknown>): void => {
  act(() => {
    realtime.handler?.({ new: row });
  });
};

describe('useDmChat', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    realtime.handler = null;
    mockRemoveChannel.mockResolvedValue('ok');
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const renderChat = () => renderHook(() => useDmChat(CONV, ME, currentUser, otherUser));

  it('loads the latest page and subscribes filtered by conversation', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: true }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith(`/api/messages/${CONV}?limit=30`);
    expect(result.current.messages.map((m) => m.id)).toEqual(['a']);
    expect(result.current.hasMore).toBe(true);
    expect(realtime.filter).toBe(`conversation_id=eq.${CONV}`);
  });

  it('refetches by API on a metadata-only realtime event (post-RLS payload)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({
      messages: [dm('b', OTHER, 'nuevo', '2026-10-20T10:01:00Z'), dm('a', OTHER, 'hola', '2026-10-20T10:00:00Z')],
    }));
    fire({ id: 'b', conversation_id: CONV, created_at: '2026-10-20T10:01:00Z' });

    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'b']));
    expect(result.current.messages[1].content).toBe('nuevo');
    expect(fetchMock).toHaveBeenLastCalledWith(`/api/messages/${CONV}?limit=30`);
  });

  it('still works with today\'s full payload (content ignored, API is the source)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('b', OTHER, 'del servidor', '2026-10-20T10:01:00Z')] }));
    fire({ id: 'b', conversation_id: CONV, sender_id: OTHER, content: 'del evento', created_at: '2026-10-20T10:01:00Z' });

    await waitFor(() => expect(result.current.messages).toHaveLength(1));
    expect(result.current.messages[0].content).toBe('del servidor');
  });

  it('ignores events for other conversations, known ids and own pending sends', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({ message: dm('mine', ME, 'yo', '2026-10-20T10:02:00Z') }));
    await act(async () => {
      await result.current.sendMessage(' yo ');
    });
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'mine']);
    const callsBefore = fetchMock.mock.calls.length;

    fire({ id: 'z', conversation_id: 'other-conversation', created_at: 'x' });
    fire({ id: 'a', conversation_id: CONV, created_at: 'x' });
    fire({ id: 'mine', conversation_id: CONV, created_at: 'x' });

    expect(fetchMock.mock.calls.length).toBe(callsBefore);
  });

  it('replaces the optimistic bubble when the event arrives before the POST response', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    let resolvePost: (value: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { resolvePost = resolve; }));
    let sendPromise: Promise<boolean> = Promise.resolve(false);
    act(() => {
      sendPromise = result.current.sendMessage('yo');
    });
    expect(result.current.messages[0].id.startsWith('temp-')).toBe(true);

    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('real', ME, 'yo', '2026-10-20T10:02:00Z')] }));
    fire({ id: 'real', conversation_id: CONV, created_at: '2026-10-20T10:02:00Z' });
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['real']));

    await act(async () => {
      resolvePost(jsonResponse({ message: dm('real', ME, 'yo', '2026-10-20T10:02:00Z') }));
      await sendPromise;
    });
    expect(result.current.messages.map((m) => m.id)).toEqual(['real']);
  });

  it('coalesces bursts of events into one extra refetch', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    let resolveFirst: (value: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveFirst = resolve; }));
    fetchMock.mockResolvedValueOnce(jsonResponse({
      messages: [dm('c', OTHER, '3', '2026-10-20T10:03:00Z'), dm('b', OTHER, '2', '2026-10-20T10:02:00Z')],
    }));

    fire({ id: 'b', conversation_id: CONV, created_at: 't' });
    fire({ id: 'c', conversation_id: CONV, created_at: 't' });
    fire({ id: 'd', conversation_id: CONV, created_at: 't' });

    await act(async () => {
      resolveFirst(jsonResponse({ messages: [dm('b', OTHER, '2', '2026-10-20T10:02:00Z')] }));
    });

    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['b', 'c']));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('logs and keeps state when the refetch fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({}, false));
    fire({ id: 'b', conversation_id: CONV, created_at: 't' });
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Could not refresh DM messages after realtime event'));

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    fire({ id: 'c', conversation_id: CONV, created_at: 't' });
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Error refreshing DM messages', { detail: 'offline' }));

    expect(result.current.messages.map((m) => m.id)).toEqual(['a']);
    expect(result.current.error).toBeNull();
  });

  it('removes the channel on unmount', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result, unmount } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));
    unmount();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it('surfaces load and send errors and rolls back the optimistic bubble', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Sin acceso' }, false));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Sin acceso');

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Bloqueado' }, false));
    let ok = true;
    await act(async () => {
      ok = await result.current.sendMessage('hola');
    });
    expect(ok).toBe(false);
    expect(result.current.error).toBe('Bloqueado');
    expect(result.current.messages).toHaveLength(0);

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      ok = await result.current.sendMessage('hola');
    });
    expect(ok).toBe(false);
    expect(result.current.messages).toHaveLength(0);
  });

  it('loads older pages with the oldest message as cursor', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('b', OTHER, '2', '2026-10-20T10:02:00Z')], hasMore: true }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [dm('a', OTHER, '1', '2026-10-20T10:01:00Z')], hasMore: false }));
    await act(async () => {
      await result.current.loadMore();
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/messages/${CONV}?limit=30&cursor=${encodeURIComponent('2026-10-20T10:02:00Z')}`,
    );
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'b']);
    expect(result.current.hasMore).toBe(false);
  });
});
