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

import { useInitiativeChat } from '../useInitiativeChat';

const INI = '22222222-2222-4222-8222-222222222222';
const ME = 'me-id';
const OTHER = 'other-id';
const currentUser = { name: 'Yo', alias: 'yo', profilePhotoUrl: null };
const participants = [{ user_id: OTHER, name: 'Otra', alias: 'otra', profile_photo_url: null }];

const im = (id: string, user: string, content: string, created_at: string) => ({
  id,
  initiative_id: INI,
  user_id: user,
  content,
  created_at,
  user_name: user === ME ? 'Yo' : 'Otra',
  user_alias: null,
  user_profile_photo_url: null,
});

const jsonResponse = (body: unknown, ok = true): Response =>
  ({ ok, json: async () => body }) as unknown as Response;

const fire = (row: Record<string, unknown>): void => {
  act(() => {
    realtime.handler?.({ new: row });
  });
};

describe('useInitiativeChat', () => {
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

  const renderChat = () => renderHook(() => useInitiativeChat(INI, ME, currentUser, participants));

  it('loads messages and subscribes filtered by initiative', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [im('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith(`/api/initiatives/${INI}/messages?limit=30`);
    expect(realtime.filter).toBe(`initiative_id=eq.${INI}`);
    expect(result.current.messages.map((m) => m.id)).toEqual(['a']);
  });

  it('refetches by API on a metadata-only realtime event and merges by id', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [im('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({
      messages: [im('b', OTHER, 'nuevo', '2026-10-20T10:01:00Z'), im('a', OTHER, 'hola', '2026-10-20T10:00:00Z')],
    }));
    fire({ id: 'b', initiative_id: INI, created_at: '2026-10-20T10:01:00Z' });

    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'b']));
    expect(result.current.messages[1]).toMatchObject({ content: 'nuevo', user_name: 'Otra' });
    expect(fetchMock).toHaveBeenLastCalledWith(`/api/initiatives/${INI}/messages?limit=30`);
  });

  it('ignores events for other initiatives, known ids and own pending sends', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [im('a', OTHER, 'hola', '2026-10-20T10:00:00Z')], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({ message: im('mine', ME, 'yo', '2026-10-20T10:02:00Z') }));
    await act(async () => {
      await result.current.sendMessage('yo');
    });
    const callsBefore = fetchMock.mock.calls.length;

    fire({ id: 'z', initiative_id: 'other', created_at: 'x' });
    fire({ id: 'a', initiative_id: INI, created_at: 'x' });
    fire({ id: 'mine', initiative_id: INI, created_at: 'x' });

    expect(fetchMock.mock.calls.length).toBe(callsBefore);
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'mine']);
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

    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [im('real', ME, 'yo', '2026-10-20T10:02:00Z')] }));
    fire({ id: 'real', initiative_id: INI, created_at: '2026-10-20T10:02:00Z' });
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['real']));

    await act(async () => {
      resolvePost(jsonResponse({ message: im('real', ME, 'yo', '2026-10-20T10:02:00Z') }));
      await sendPromise;
    });
    expect(result.current.messages.map((m) => m.id)).toEqual(['real']);
  });

  it('coalesces bursts into one extra refetch', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    let resolveFirst: (value: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveFirst = resolve; }));
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [im('c', OTHER, '3', 't3'), im('b', OTHER, '2', 't2')] }));

    fire({ id: 'b', initiative_id: INI, created_at: 't' });
    fire({ id: 'c', initiative_id: INI, created_at: 't' });

    await act(async () => {
      resolveFirst(jsonResponse({ messages: [im('b', OTHER, '2', 't2')] }));
    });
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['b', 'c']));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('logs and keeps state when the refetch fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({}, false));
    fire({ id: 'b', initiative_id: INI, created_at: 't' });
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Could not refresh initiative messages after realtime event'));

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    fire({ id: 'c', initiative_id: INI, created_at: 't' });
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Error refreshing initiative messages', { detail: 'offline' }));
    expect(result.current.messages).toHaveLength(0);
  });

  it('surfaces send errors, rolls back, and removes the channel on unmount', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ messages: [], hasMore: false }));
    const { result, unmount } = renderChat();
    await waitFor(() => expect(result.current.loading).toBe(false));

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'No eres participante' }, false));
    await act(async () => {
      await result.current.sendMessage('hola');
    });
    expect(result.current.error).toBe('No eres participante');
    expect(result.current.messages).toHaveLength(0);

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });
});
