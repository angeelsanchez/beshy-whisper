import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import TownBuildingSheet from '@/components/town/TownBuildingSheet';
import { createFetchRouter } from './fetch-router';
import { makeTown } from './fixtures';

let router: ReturnType<typeof createFetchRouter>;

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('TownBuildingSheet', () => {
  it('shows level, hours, milestone, next level and empty plaques', async () => {
    router.on('GET /api/town/plaques?kind=lectura', () => ({ status: 200, body: { plaques: [] } }));
    render(<TownBuildingSheet town={makeTown('pro')} buildingId="biblioteca" onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Biblioteca' })).toBeDefined();
    expect(screen.getByText('Nivel 2 de 5 · 6 h de foco')).toBeDefined();
    expect(screen.getByText('Cinco horas leyendo: la caseta se ha hecho biblioteca.')).toBeDefined();
    expect(screen.getByText('El siguiente nivel llega con 9 h más de foco aquí.')).toBeDefined();
    expect(screen.getByText('Cargando placas...')).toBeDefined();
    expect(await screen.findByText(/Aún no hay placas/)).toBeDefined();
  });

  it('explains scaffolding without guilt and shows plaque errors', async () => {
    router.on('GET /api/town/plaques?kind=trabajo', () => ({ status: 500, body: { error: 'Error interno' } }));
    render(<TownBuildingSheet town={makeTown('pro')} buildingId="taller" onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Taller' })).toBeDefined();
    expect(screen.getByText(/Solar · 30 min de foco/)).toBeDefined();
    expect(screen.getByText(/la obra está en andamio y se retoma en la próxima/)).toBeDefined();
    expect(await screen.findByText('Error interno')).toBeDefined();
  });

  it('shows hidden levels above the plan cap calmly (downgrade keeps progress)', async () => {
    render(<TownBuildingSheet town={makeTown('plus')} buildingId="plaza" onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Plaza arbolada' })).toBeDefined();
    expect(screen.getByText(/Tu tiempo ya ha levantado el nivel 5. Tu plan muestra hasta el 4; no se pierde nada./)).toBeDefined();
    expect(screen.queryByText(/El siguiente nivel llega/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe('/precios');
    expect(await screen.findByText('missing')).toBeDefined();
  });

  it('shows locked districts with a Plus note', async () => {
    render(<TownBuildingSheet town={makeTown('free', {}, { baseDistrict: 'estudio' })} buildingId="biblioteca" onClose={vi.fn()} />);
    expect(screen.getByText(/Con Plus se ven todos los barrios/)).toBeDefined();
    expect(screen.queryByText(/Nivel/)).toBeNull();
    expect(await screen.findByText('missing')).toBeDefined();
  });

  it('shows specials: progress when not reached, milestone when built, Pro lock', () => {
    const { unmount } = render(<TownBuildingSheet town={makeTown('pro', { frogsEaten: 3 })} buildingId="faro" onClose={vi.fn()} />);
    expect(screen.getByText('3 de 100 sapos')).toBeDefined();
    unmount();
    const { unmount: u2 } = render(<TownBuildingSheet town={makeTown('pro')} buildingId="observatorio" onClose={vi.fn()} />);
    expect(screen.getByText('Cincuenta horas de foco: un observatorio para mirar lejos.')).toBeDefined();
    u2();
    const { unmount: u3 } = render(<TownBuildingSheet town={makeTown('pro', { focusDays: 4 })} buildingId="torre_reloj" onClose={vi.fn()} />);
    expect(screen.getByText('4 de 30 días')).toBeDefined();
    u3();
    render(<TownBuildingSheet town={makeTown('plus', { minutesByKind: { lectura: 60, estudio: 0, trabajo: 0, creacion: 0, otro: 0 } })} buildingId="observatorio" onClose={vi.fn()} />);
    expect(screen.getByText('1 h de 50 h')).toBeDefined();
    expect(screen.getByText('Los edificios especiales están en Pro.')).toBeDefined();
  });

  it('renders nothing for an unknown building', () => {
    const { container } = render(<TownBuildingSheet town={makeTown()} buildingId={'nada' as 'faro'} onClose={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('offers "Construir aquí" with the building preselected in /focus', async () => {
    render(<TownBuildingSheet town={makeTown('pro')} buildingId="estudio_artista" onClose={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Construir aquí' }).getAttribute('href')).toBe('/focus?construir=estudio_artista');
    expect(await screen.findByText('missing')).toBeDefined();
  });

  it('offers it to Base before choosing a district, but not on locked districts once chosen', async () => {
    const { unmount } = render(<TownBuildingSheet town={makeTown('free')} buildingId="biblioteca" onClose={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Construir aquí' }).getAttribute('href')).toBe('/focus?construir=biblioteca');
    expect(await screen.findByText('missing')).toBeDefined();
    unmount();
    render(<TownBuildingSheet town={makeTown('free', {}, { baseDistrict: 'estudio' })} buildingId="biblioteca" onClose={vi.fn()} />);
    expect(screen.queryByRole('link', { name: 'Construir aquí' })).toBeNull();
    expect(await screen.findByText('missing')).toBeDefined();
  });

  it('never offers it on special buildings', () => {
    render(<TownBuildingSheet town={makeTown('pro')} buildingId="faro" onClose={vi.fn()} />);
    expect(screen.queryByRole('link', { name: 'Construir aquí' })).toBeNull();
  });
});
