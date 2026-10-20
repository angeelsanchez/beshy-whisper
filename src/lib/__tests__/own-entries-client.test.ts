import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  OWN_ENTRIES_ENDPOINT,
  OwnEntriesError,
  buildOwnEntriesUrl,
  fetchOwnEntries,
} from '../own-entries-client';

function stubFetch(response: { ok: boolean; status?: number; body?: unknown }): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => ({
    ok: response.ok,
    status: response.status ?? (response.ok ? 200 : 500),
    json: async () => response.body,
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildOwnEntriesUrl', () => {
  it('only sends the preset when nothing else is given', () => {
    expect(buildOwnEntriesUrl({ fields: 'list' })).toBe(`${OWN_ENTRIES_ENDPOINT}?fields=list`);
  });

  it('serialises dates as ISO strings and keeps string bounds as-is', () => {
    const url = new URL(
      buildOwnEntriesUrl({
        fields: 'dates',
        from: new Date('2026-10-21T00:00:00.000Z'),
        to: '2026-10-22',
        franja: 'NOCHE',
        entryId: 'abc',
        limit: 1,
      }),
      'http://localhost',
    );
    expect(url.pathname).toBe(OWN_ENTRIES_ENDPOINT);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fields: 'dates',
      from: '2026-10-21T00:00:00.000Z',
      to: '2026-10-22',
      franja: 'NOCHE',
      entryId: 'abc',
      limit: '1',
    });
  });
});

describe('fetchOwnEntries', () => {
  it('returns the entries and window, uncached', async () => {
    const entries = [{ id: 'e1', fecha: '2026-10-21T09:00:00Z', franja: 'DIA' }];
    const fetchMock = stubFetch({ ok: true, body: { entries, windowStart: '2026-09-22' } });
    const controller = new AbortController();

    const result = await fetchOwnEntries({ fields: 'dates', signal: controller.signal });

    expect(result).toEqual({ entries, windowStart: '2026-09-22' });
    expect(fetchMock).toHaveBeenCalledWith(`${OWN_ENTRIES_ENDPOINT}?fields=dates`, {
      signal: controller.signal,
      cache: 'no-store',
    });
  });

  it('normalises a malformed body to an empty, unwindowed result', async () => {
    stubFetch({ ok: true, body: { entries: 'nope', windowStart: 42 } });
    expect(await fetchOwnEntries({ fields: 'list' })).toEqual({ entries: [], windowStart: null });
  });

  it('throws an OwnEntriesError carrying the status when the request fails', async () => {
    stubFetch({ ok: false, status: 401 });
    const error = await fetchOwnEntries({ fields: 'list' }).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(OwnEntriesError);
    expect((error as OwnEntriesError).status).toBe(401);
    expect((error as OwnEntriesError).name).toBe('OwnEntriesError');
  });
});
