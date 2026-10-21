import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { deleteOwnNote, fetchGrowth, fetchPieces, fetchPlaques, fetchTown, fetchVisitPieces, formatTownDate, patchTownSettings } from '@/components/town/town-api';
import { createFetchRouter } from './fetch-router';

let router: ReturnType<typeof createFetchRouter>;

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('town-api', () => {
  it('returns data on success and never caches', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: 1 } }));
    expect(await fetchTown()).toEqual({ ok: true, status: 200, data: { town: 1 }, error: null, upgradeRequired: false });
    expect(router.fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('flags upgradeRequired 403s and reads server errors', async () => {
    router.on('PATCH /api/town/settings', () => ({ status: 403, body: { error: 'Pro', upgradeRequired: true } }));
    expect(await patchTownSettings({ name: 'x' })).toMatchObject({ ok: false, status: 403, error: 'Pro', upgradeRequired: true });
    router.on('DELETE /api/town/notes/n%2F1', () => ({ status: 404, body: { error: 'No encontrado' } }));
    expect(await deleteOwnNote('n/1')).toMatchObject({ error: 'No encontrado', upgradeRequired: false });
  });

  it('handles bodies that are not JSON and network failures', async () => {
    router.fetchMock.mockResolvedValueOnce({ ok: false, status: 502, json: () => Promise.reject(new Error('html')) } as unknown as Response);
    expect(await fetchPlaques('lectura')).toMatchObject({ ok: false, status: 502, error: 'No se pudo completar' });
    router.fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchGrowth('s')).toMatchObject({ ok: false, status: 0, error: 'Sin conexión' });
  });

  it('asks for own and visited pieces', async () => {
    router.on('GET /api/town/pieces', () => ({ status: 200, body: { districts: [] } }));
    router.on('GET /api/town/u%2F1/pieces', () => ({ status: 403, body: { error: 'No' } }));
    expect(await fetchPieces()).toMatchObject({ ok: true, data: { districts: [] } });
    expect(await fetchVisitPieces('u/1')).toMatchObject({ ok: false, error: 'No' });
  });

  it('formats dates and ISO timestamps in Spanish', () => {
    expect(formatTownDate('2026-10-21')).toBe('21 de octubre');
    expect(formatTownDate('2026-10-20T10:00:00Z')).toBe('20 de octubre');
  });
});
