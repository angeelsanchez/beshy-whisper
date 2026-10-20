import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TownList from '@/components/town/TownList';
import { makeTown } from './fixtures';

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
});
