import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FrogApiError, errorMessage, frogApi } from '../frog-api';

const fetchMock = vi.fn();

function respond(body: unknown, status = 200): void {
  fetchMock.mockResolvedValueOnce({ ok: status < 400, status, json: async () => body });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('frogApi', () => {
  it('calls every endpoint with the right method and payload', async () => {
    const frog = { id: 'f' };
    const calls: Array<[() => Promise<unknown>, string, string | undefined, unknown]> = [
      [() => frogApi.overview(), '/api/frogs', undefined, { today: null }],
      [() => frogApi.create({ title: 't', firstStep: 's' }), '/api/frogs', 'POST', { frog }],
      [() => frogApi.update('f', { action: 'done' }), '/api/frogs/f', 'PATCH', { frog }],
      [() => frogApi.remove('f'), '/api/frogs/f', 'DELETE', {}],
      [() => frogApi.addSteps('f', null, ['a']), '/api/frogs/f/steps', 'POST', { frog }],
      [() => frogApi.updateStep('f', 's', { done: true }), '/api/frogs/f/steps/s', 'PATCH', { frog }],
      [() => frogApi.removeStep('f', 's'), '/api/frogs/f/steps/s', 'DELETE', { frog }],
      [() => frogApi.templates('miedo'), '/api/frogs/templates?barrier=miedo', undefined, { templates: [{ barrier: 'miedo' }] }],
      [() => frogApi.history(), '/api/frogs/history', undefined, { frogs: [] }],
      [() => frogApi.history('2026-10-01'), '/api/frogs/history?before=2026-10-01', undefined, { frogs: [] }],
      [() => frogApi.review(), '/api/frogs/review', undefined, {}],
      [() => frogApi.reminder(), '/api/frogs/reminder', undefined, {}],
      [() => frogApi.saveReminder({ enabled: true, time: '08:00' }), '/api/frogs/reminder', 'PUT', {}],
      [() => frogApi.share(), '/api/frogs/share', undefined, {}],
      [() => frogApi.invite('p'), '/api/frogs/share', 'POST', {}],
      [() => frogApi.updateShare({ action: 'accept' }), '/api/frogs/share', 'PATCH', {}],
      [() => frogApi.endShare(), '/api/frogs/share', 'DELETE', {}],
      [() => frogApi.saveAsPrivateWhisper('m', 'DIA'), '/api/posts/create', 'POST', {}],
    ];
    for (const [call, url, method, body] of calls) {
      respond(body);
      await call();
      const [calledUrl, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit | undefined];
      expect(calledUrl).toBe(url);
      expect(init?.method).toBe(method);
    }
    respond({ templates: [] });
    expect(await frogApi.templates('enorme')).toBeNull();
    expect(JSON.parse(String(fetchMock.mock.calls[17][1]?.body))).toEqual({ mensaje: 'm', franja: 'DIA', is_private: true });
  });

  it('throws FrogApiError with server message and upgrade flag', async () => {
    respond({ error: 'Plus', upgradeRequired: true }, 403);
    const error = await frogApi.overview().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FrogApiError);
    expect(error).toMatchObject({ message: 'Plus', status: 403, upgradeRequired: true });
  });

  it('falls back to a generic message for unreadable errors', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => { throw new Error('no json'); } });
    const error = await frogApi.overview().catch((e: unknown) => e);
    expect(errorMessage(error)).toBe('No se pudo guardar. Inténtalo de nuevo.');
    expect(errorMessage(new Error('x'))).toBe('No se pudo guardar. Inténtalo de nuevo.');
  });
});
