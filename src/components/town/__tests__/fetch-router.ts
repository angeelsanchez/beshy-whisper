import { vi } from 'vitest';

export type Handler = (init?: RequestInit) => { status: number; body: unknown };

/** Router de fetch para tests: `on('GET /api/town', …)`; varias respuestas se consumen en orden. */
export function createFetchRouter() {
  const routes: Record<string, Handler[]> = {};
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const queue = routes[key] ?? [];
    const handler = queue.length > 1 ? queue.shift() : queue[0];
    const { status, body } = handler ? handler(init) : { status: 404, body: { error: 'missing' } };
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
  });
  return {
    fetchMock,
    on(key: string, handler: Handler): void {
      (routes[key] ??= []).push(handler);
    },
    bodies(key: string): unknown[] {
      return fetchMock.mock.calls
        .filter(([url, init]) => `${init?.method ?? 'GET'} ${url}` === key)
        .map(([, init]) => JSON.parse(String(init?.body)));
    },
  };
}
