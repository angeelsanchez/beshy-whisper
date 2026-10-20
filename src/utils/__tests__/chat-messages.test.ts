import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  CHAT_PAGE_SIZE,
  TEMP_MESSAGE_PREFIX,
  fetchLatestMessages,
  isTempMessageId,
  mergeLatestMessages,
} from '../chat-messages';

interface Msg {
  readonly id: string;
  readonly sender: string;
  readonly content: string;
  readonly created_at: string;
  readonly read?: boolean;
}

const msg = (id: string, sender: string, content: string, created_at: string, read = false): Msg => ({
  id,
  sender,
  content,
  created_at,
  read,
});
const senderOf = (m: Msg): string => m.sender;

describe('chat-messages', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exposes the page size and temp prefix', () => {
    expect(CHAT_PAGE_SIZE).toBe(30);
    expect(isTempMessageId(`${TEMP_MESSAGE_PREFIX}1`)).toBe(true);
    expect(isTempMessageId('abc')).toBe(false);
  });

  describe('mergeLatestMessages', () => {
    it('appends new messages from the server', () => {
      const current = [msg('a', 'u1', 'hola', '2026-10-20T10:00:00Z')];
      const latest = [current[0], msg('b', 'u2', 'qué tal', '2026-10-20T10:01:00Z')];
      expect(mergeLatestMessages(current, latest, senderOf).map((m) => m.id)).toEqual(['a', 'b']);
    });

    it('replaces existing messages with the server version', () => {
      const current = [msg('a', 'u1', 'hola', '2026-10-20T10:00:00Z', false)];
      const latest = [msg('a', 'u1', 'hola', '2026-10-20T10:00:00Z', true)];
      const merged = mergeLatestMessages(current, latest, senderOf);
      expect(merged).toHaveLength(1);
      expect(merged[0].read).toBe(true);
    });

    it('replaces an optimistic message by the real one with same sender and content', () => {
      const current = [
        msg('a', 'u1', 'hola', '2026-10-20T10:00:00Z'),
        msg(`${TEMP_MESSAGE_PREFIX}x`, 'me', 'yo', '2026-10-20T10:02:00Z'),
      ];
      const latest = [current[0], msg('m', 'me', 'yo', '2026-10-20T10:02:01Z')];
      expect(mergeLatestMessages(current, latest, senderOf).map((m) => m.id)).toEqual(['a', 'm']);
    });

    it('keeps an optimistic message that has no server match yet', () => {
      const temp = msg(`${TEMP_MESSAGE_PREFIX}x`, 'me', 'yo', '2026-10-20T10:02:00Z');
      const latest = [msg('b', 'u2', 'otro', '2026-10-20T10:01:00Z'), msg('c', 'me', 'distinto', '2026-10-20T10:01:30Z')];
      expect(mergeLatestMessages([temp], latest, senderOf).map((m) => m.id)).toEqual(['b', 'c', temp.id]);
    });

    it('matches each server message to a single optimistic copy', () => {
      const t1 = msg(`${TEMP_MESSAGE_PREFIX}1`, 'me', 'ok', '2026-10-20T10:00:00Z');
      const t2 = msg(`${TEMP_MESSAGE_PREFIX}2`, 'me', 'ok', '2026-10-20T10:00:01Z');
      const latest = [msg('r1', 'me', 'ok', '2026-10-20T10:00:00Z')];
      expect(mergeLatestMessages([t1, t2], latest, senderOf).map((m) => m.id)).toEqual(['r1', t2.id]);
    });

    it('does not use a server message already on screen to replace an optimistic one', () => {
      const real = msg('r1', 'me', 'ok', '2026-10-20T10:00:00Z');
      const temp = msg(`${TEMP_MESSAGE_PREFIX}1`, 'me', 'ok', '2026-10-20T10:00:05Z');
      expect(mergeLatestMessages([real, temp], [real], senderOf).map((m) => m.id)).toEqual(['r1', temp.id]);
    });

    it('sorts by date and keeps older pages that are not in the latest page', () => {
      const current = [msg('old', 'u1', 'antiguo', '2026-10-19T10:00:00Z'), msg('a', 'u1', 'hola', '2026-10-20T10:00:00Z')];
      const latest = [msg('mid', 'u2', 'medio', '2026-10-20T09:00:00Z'), current[1]];
      expect(mergeLatestMessages(current, latest, senderOf).map((m) => m.id)).toEqual(['old', 'mid', 'a']);
    });

    it('treats unparseable dates as oldest and keeps insertion order on ties', () => {
      const current = [msg('x', 'u1', 'x', 'no-date'), msg('y', 'u1', 'y', 'no-date')];
      expect(mergeLatestMessages(current, [], senderOf).map((m) => m.id)).toEqual(['x', 'y']);
    });
  });

  describe('fetchLatestMessages', () => {
    const stubFetch = (response: Partial<Response>): ReturnType<typeof vi.fn> => {
      const fetchMock = vi.fn().mockResolvedValue(response);
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    };

    it('returns the page in ascending order', async () => {
      const fetchMock = stubFetch({
        ok: true,
        json: async () => ({ messages: [{ id: '2', content: 'b', created_at: 't2' }, { id: '1', content: 'a', created_at: 't1' }] }),
      });
      const result = await fetchLatestMessages<Msg>('/api/x');
      expect(fetchMock).toHaveBeenCalledWith('/api/x');
      expect(result?.map((m) => m.id)).toEqual(['1', '2']);
    });

    it('returns null on non-ok responses', async () => {
      stubFetch({ ok: false, json: async () => ({}) });
      expect(await fetchLatestMessages<Msg>('/api/x')).toBeNull();
    });

    it('returns null on malformed bodies', async () => {
      stubFetch({ ok: true, json: async () => null });
      expect(await fetchLatestMessages<Msg>('/api/x')).toBeNull();
      stubFetch({ ok: true, json: async () => ({ messages: 'nope' }) });
      expect(await fetchLatestMessages<Msg>('/api/x')).toBeNull();
      stubFetch({ ok: true, json: async () => ({ messages: [null] }) });
      expect(await fetchLatestMessages<Msg>('/api/x')).toBeNull();
    });
  });
});
