import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import TownView from '@/components/town/TownView';
import { DEFAULT_LAYOUT } from '@/data/town-buildings';
import { createFetchRouter } from './fetch-router';
import { makeDistrictPieces, makeTown } from './fixtures';
import { logger } from '@/lib/logger';

let router: ReturnType<typeof createFetchRouter>;

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
  localStorage.clear();
});

afterEach(() => vi.unstubAllGlobals());

describe('TownView', () => {
  it('shows a loading state then an error when the town cannot load', async () => {
    router.on('GET /api/town', () => ({ status: 500, body: { error: 'Error interno' } }));
    render(<TownView />);
    expect(screen.getByText('Cargando tu pueblo...')).toBeDefined();
    expect((await screen.findByRole('alert')).textContent).toContain('Error interno');
  });

  it('falls back to a generic error when the request fails without a message', async () => {
    router.on('GET /api/town', () => ({ status: 500, body: null }));
    render(<TownView />);
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo completar');
  });

  it('renders the map, summary and the accessible list view', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro', {}, { name: 'Villatinta', restWeekday: new Date().getDay() }) } }));
    render(<TownView />);
    expect(await screen.findByRole('heading', { name: 'Villatinta' })).toBeDefined();
    expect(screen.getByText(/171 h 30 min de foco · 31 días con foco · 3 sapos · 30 hábitos cumplidos/)).toBeDefined();
    expect(screen.getByText(/Hoy es tu día de descanso/)).toBeDefined();
    expect(screen.getByRole('group', { name: 'Mapa de Villatinta' })).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    expect(screen.getByRole('button', { name: 'Alejar' })).toBeDefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Lista' }));
    expect(screen.getByRole('list', { name: 'Edificios del pueblo' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Alejar' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cómo se construye' })).toBeNull();
    await userEvent.click(screen.getByText('¿Cómo crece?'));
    expect(screen.getByText(/los sapos plantan árboles y los hábitos añaden detalles/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Empezar a construir' }).getAttribute('href')).toBe('/focus');
    await userEvent.click(screen.getByRole('tab', { name: 'Dibujo' }));
    expect(screen.getByRole('group', { name: /^Mapa de/ })).toBeDefined();
  });

  it('shows the empty-town invitation and the next habit detail', async () => {
    router.on('GET /api/town', () => ({
      status: 200,
      body: { town: makeTown('free', { minutesByKind: { lectura: 0, estudio: 0, trabajo: 0, creacion: 0, otro: 0 }, focusDays: 0, frogsEaten: 1, habitCompletions: 1 }) },
    }));
    render(<TownView />);
    expect(await screen.findByRole('heading', { name: 'Cómo se construye' })).toBeDefined();
    expect(screen.getByText('Elige qué construir.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Empezar a construir' }).getAttribute('href')).toBe('/focus');
    expect(screen.queryByText('¿Cómo crece?')).toBeNull();
    expect(screen.getByText(/0 min de foco · 1 sapo · 1 hábito cumplido/)).toBeDefined();
    expect(screen.getByText(/Próximo detalle: una farola en la calle mayor \(al llegar a 7 hábitos cumplidos\)/)).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Tu pueblo' })).toBeDefined();
  });

  it('draws the session pieces and opens the plaque of one from the map and the list', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    router.on('GET /api/town/pieces', () => ({ status: 200, body: { districts: makeDistrictPieces() } }));
    router.on('GET /api/town/plaques?kind=lectura', () => ({ status: 200, body: { plaques: [{ id: 'piece-3', note: 'Capítulo 3 entero', minutes: 25, date: '2026-10-04T09:00:00Z' }] } }));
    render(<TownView />);
    await userEvent.click(await screen.findByRole('button', { name: 'Casa de lectura mediana, 4 de octubre: ver placa' }));
    const dialog = screen.getByRole('dialog', { name: 'Casa de lectura mediana' });
    expect(within(dialog).getByRole('img', { name: 'Casa de lectura mediana' })).toBeDefined();
    expect(within(dialog).getByText('4 de octubre · 25 min')).toBeDefined();
    expect(await within(dialog).findByText('Capítulo 3 entero')).toBeDefined();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Lista' }));
    expect(screen.getByText('Y 6 piezas más antiguas en la manzana.')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: /Casa de lectura mediana · 25 min/ }));
    expect(screen.getByRole('dialog', { name: 'Casa de lectura mediana' })).toBeDefined();
  });

  it('still shows the town when the pieces cannot load', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    router.on('GET /api/town/pieces', () => ({ status: 500, body: { error: 'Error interno' } }));
    render(<TownView />);
    expect(await screen.findByRole('group', { name: /^Mapa de/ })).toBeDefined();
    await waitFor(() => expect(logger.warn).toHaveBeenCalledWith('Could not load town pieces', { status: 500 }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('opens a building sheet with its plaques', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    router.on('GET /api/town/plaques?kind=lectura', () => ({ status: 200, body: { plaques: [{ id: 'p1', note: 'Terminé el capítulo 3', minutes: 50, date: '2026-10-20T10:00:00Z' }] } }));
    render(<TownView />);
    await userEvent.click(await screen.findByRole('button', { name: /^Biblioteca, nivel 2/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Terminé el capítulo 3')).toBeDefined();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the mailbox and deletes a note after confirming', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    router.on('GET /api/town/notes', () => ({ status: 200, body: { notes: [{ id: 'n1', body: 'Qué bonita', date: '2026-10-21', createdAt: 'x', author: { id: 'a', name: 'Ana' } }] } }));
    router.on('DELETE /api/town/notes/n1', () => ({ status: 200, body: { ok: true } }));
    render(<TownView />);
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir el buzón' }));
    expect(await screen.findByText('Qué bonita')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Borrar nota de Ana' }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    expect(await screen.findByText('El buzón está vacío.')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Buzón: notas de tus visitas' }));
    expect(await screen.findByRole('dialog')).toBeDefined();
  });

  it('toggles paper mode, which hides the town, and brings it back', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    router.on('PATCH /api/town/settings', () => ({ status: 200, body: { town: makeTown('pro', {}, { paperMode: true }) } }));
    router.on('PATCH /api/town/settings', () => ({ status: 200, body: { town: makeTown() } }));
    render(<TownView />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Modo papel' }));
    expect(await screen.findByRole('heading', { name: 'Modo papel' })).toBeDefined();
    expect(screen.queryByRole('group', { name: /^Mapa de/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar el pueblo' }));
    expect(await screen.findByRole('group', { name: /^Mapa de/ })).toBeDefined();
    expect(router.bodies('PATCH /api/town/settings')).toEqual([{ paperMode: true }, { paperMode: false }]);
  });

  it('shows the upgrade prompt for Pro-only settings and a plain error otherwise', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro') } }));
    router.on('PATCH /api/town/settings', () => ({ status: 403, body: { error: 'Poner nombre a tu pueblo está en Pro.', upgradeRequired: true } }));
    router.on('PATCH /api/town/settings', () => ({ status: 409, body: { error: 'Podrás cambiar de barrio a partir del 1 de noviembre' } }));
    render(<TownView />);
    await userEvent.type(await screen.findByLabelText('Nombre del pueblo'), 'Villa');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Esta función es de Plus/Pro')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    await userEvent.selectOptions(screen.getByLabelText('Día de descanso'), '1');
    expect((await screen.findByRole('alert')).textContent).toContain('Podrás cambiar de barrio');
  });

  it('lets Pro arrange buildings by tapping and saves the layout', async () => {
    const town = makeTown('pro');
    router.on('GET /api/town', () => ({ status: 200, body: { town } }));
    router.on('PATCH /api/town/settings', () => ({ status: 200, body: { town } }));
    render(<TownView />);
    await userEvent.click(await screen.findByRole('tab', { name: 'Lista' }));
    await userEvent.click(screen.getByRole('button', { name: 'Colocar edificios' }));
    expect(screen.getByText('Toca un edificio para moverlo.')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Parcela libre 9' }));
    await userEvent.click(screen.getByRole('button', { name: /^Biblioteca, nivel 2/ }));
    expect(screen.getByText('Toca la parcela a la que quieres moverlo.')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Parcela libre 9' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar posiciones' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Guardar posiciones' })).toBeNull());
    expect(router.bodies('PATCH /api/town/settings')).toEqual([{ layout: { ...DEFAULT_LAYOUT, biblioteca: 8 } }]);
  });

  it('can reset or cancel arranging', async () => {
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro', {}, { layout: { biblioteca: 8 } }) } }));
    router.on('PATCH /api/town/settings', () => ({ status: 500, body: { error: 'Error interno' } }));
    render(<TownView />);
    await userEvent.click(await screen.findByRole('button', { name: 'Colocar edificios' }));
    await userEvent.click(screen.getByRole('button', { name: 'Como al principio' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar posiciones' }));
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(router.bodies('PATCH /api/town/settings')).toEqual([{ layout: DEFAULT_LAYOUT }]);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('button', { name: 'Guardar posiciones' })).toBeNull();
  });

  it('fades in buildings that levelled up since the last visit', async () => {
    localStorage.setItem('beshy-town-seen-levels', JSON.stringify({ biblioteca: 1 }));
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    const { container } = render(<TownView />);
    await screen.findByRole('group', { name: /^Mapa de/ });
    expect(container.querySelector('[data-building="biblioteca"]')?.getAttribute('class')).toContain('animate-fade-in');
    expect(container.querySelector('[data-building="taller"]')?.getAttribute('class')).not.toContain('animate-fade-in');
    expect(JSON.parse(localStorage.getItem('beshy-town-seen-levels') ?? '{}').biblioteca).toBe(2);
  });

  it('survives broken or unavailable storage', async () => {
    localStorage.setItem('beshy-town-seen-levels', '{bad');
    router.on('GET /api/town', () => ({ status: 200, body: { town: makeTown() } }));
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    render(<TownView />);
    expect(await screen.findByRole('group', { name: /^Mapa de/ })).toBeDefined();
    setItem.mockRestore();
  });
});
