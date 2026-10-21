import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TownList from '@/components/town/TownList';
import { makeDistrictPieces, makeTown } from './fixtures';

describe('TownList', () => {
  it('lists every building with level, hours and calm plan labels for the owner', async () => {
    const town = makeTown('free', {}, { baseDistrict: 'estudio' });
    const onSelect = vi.fn();
    render(<TownList scene={town.scene} town={town} onSelect={onSelect} />);
    expect(screen.getByText('Escuela, nivel 2: Escuela')).toBeDefined();
    expect(screen.getByText('45 h de foco')).toBeDefined();
    expect(screen.getByText('Biblioteca: disponible en Plus')).toBeDefined();
    const plus = screen.getByRole('link', { name: 'Biblioteca: ver plan Plus' });
    expect(plus.getAttribute('href')).toBe('/precios');
    expect(screen.getByRole('link', { name: 'Faro: ver plan Pro' })).toBeDefined();
    expect(screen.getByText('3 árboles plantados por sapos comidos.')).toBeDefined();
    expect(screen.getByText(/Detalles por hábitos cumplidos: un banco junto al camino/)).toBeDefined();
    await userEvent.click(screen.getByText('Escuela, nivel 2: Escuela'));
    expect(onSelect).toHaveBeenCalledWith('escuela');
  });

  it('shows unreached special requirements for Pro and one-tree/no-tree copy', () => {
    const town = makeTown('pro', { frogsEaten: 1, habitCompletions: 0, focusDays: 2 });
    const { unmount } = render(<TownList scene={town.scene} town={town} />);
    expect(screen.getByText(/Tras 30 días distintos con foco/)).toBeDefined();
    expect(screen.getByText('Un árbol plantado por un sapo comido.')).toBeDefined();
    expect(screen.queryByText(/Detalles por hábitos/)).toBeNull();
    unmount();
    const empty = makeTown('pro', { frogsEaten: 0 });
    render(<TownList scene={empty.scene} />);
    expect(screen.getByText('Aún no hay árboles: cada sapo comido planta uno.')).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/de foco$/)).toBeNull();
  });

  it('lists pieces per district with size, minutes and date, the manzana and hidden districts', async () => {
    const town = makeTown('pro');
    const onPiece = vi.fn();
    render(<TownList scene={town.scene} town={town} pieces={makeDistrictPieces()} onPiece={onPiece} />);
    expect(screen.getByRole('heading', { name: 'Piezas' })).toBeDefined();
    expect(screen.getByText('Biblioteca · 3 piezas')).toBeDefined();
    const reading = screen.getByRole('list', { name: 'Piezas de biblioteca' });
    expect(reading.textContent).toContain('Andamio de una casa de lectura diminuta · 12 min · 3 de octubre');
    expect(reading.textContent).toContain('Casa de lectura enorme · 1 h 35 min · 2 de octubre');
    expect(screen.getByText('Y 6 piezas más antiguas en la manzana.')).toBeDefined();
    expect(screen.getByText('Taller: 2 piezas guardadas. Con Plus se ven en tu pueblo.')).toBeDefined();
    expect(screen.queryByText(/Estudio de artista ·/)).toBeNull();
    expect(screen.getByText('Plaza · 1 pieza')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: /Casa de lectura mediana · 25 min · 4 de octubre/ }));
    expect(onPiece).toHaveBeenCalledWith(expect.objectContaining({ id: 'piece-3' }));
  });

  it('lists visitor pieces without minutes or plaque buttons, and says when there are none yet', () => {
    const town = makeTown('pro');
    const visitor = makeDistrictPieces().map((d) => ({ ...d, pieces: d.pieces.map(({ id, kind, size, status, date }) => ({ id, kind, size, status, date })) }));
    const { unmount } = render(<TownList scene={town.scene} pieces={visitor} />);
    expect(screen.getByRole('list', { name: 'Piezas de biblioteca' }).textContent).toContain('Casa de lectura mediana · 4 de octubre');
    expect(screen.queryByText(/Con placa/)).toBeNull();
    unmount();
    render(<TownList scene={town.scene} pieces={[]} />);
    expect(screen.getByText('Aún no hay piezas: cada sesión de foco deja una junto a su edificio.')).toBeDefined();
  });
});
