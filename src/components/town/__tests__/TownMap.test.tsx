import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BUILDING_IDS, MAX_BUILDING_LEVEL, TREE_SPOTS } from '@/data/town-buildings';
import type { SceneBuilding, TownScene } from '@/lib/town';
import TownMap from '@/components/town/TownMap';
import { makeTown } from './fixtures';

function scene(buildings: SceneBuilding[], extra: Partial<TownScene> = {}): TownScene {
  return { buildings, trees: [], details: [], ...extra };
}

function building(id: SceneBuilding['id'], slot: number, overrides: Partial<SceneBuilding> = {}): SceneBuilding {
  return { id, slot, level: 1, state: 'built', scaffolding: false, progress: 0.5, lock: null, label: `${id} label`, ...overrides };
}

describe('TownMap', () => {
  it('draws every building at every level, plus plots, foundations, locks and scaffolding', () => {
    for (let level = 1; level <= MAX_BUILDING_LEVEL; level += 1) {
      const { container, unmount } = render(
        <TownMap scene={scene(BUILDING_IDS.map((id, slot) => building(id, slot, { level, scaffolding: level === 2, progress: level / 5 })))} label="Mapa" />,
      );
      expect(container.querySelectorAll('[data-building]')).toHaveLength(BUILDING_IDS.length);
      for (const id of BUILDING_IDS) {
        expect(container.querySelector(`[data-building="${id}"]`)?.querySelectorAll('polygon, line, path, ellipse').length).toBeGreaterThan(3);
      }
      unmount();
    }
    const { container } = render(
      <TownMap
        scene={scene([
          building('biblioteca', 1, { state: 'empty', level: 0 }),
          building('escuela', 2, { state: 'foundation', level: 0, scaffolding: true }),
          building('taller', 3, { state: 'locked', level: 0, lock: 'plus' }),
        ])}
        label="Mapa"
      />,
    );
    expect(container.querySelectorAll('[data-building]')).toHaveLength(3);
  });

  it('draws more ink as a building levels up', () => {
    const count = (level: number): number => {
      const { container, unmount } = render(<TownMap scene={scene([building('biblioteca', 1, { level })])} label="Mapa" />);
      const n = container.querySelector('[data-building="biblioteca"]')?.querySelectorAll('*').length ?? 0;
      unmount();
      return n;
    };
    expect(count(5)).toBeGreaterThan(count(3));
    expect(count(3)).toBeGreaterThan(count(1));
  });

  it('renders trees, habit details and the mailbox; ignores unknown details', () => {
    const town = makeTown('pro', { frogsEaten: TREE_SPOTS.length * 3, habitCompletions: 400 });
    const { container } = render(
      <TownMap scene={{ ...town.scene, details: [...town.scene.details, { id: 'nope', kind: 'banco', label: 'x' }] }} label="Mapa" />,
    );
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('Mapa');
    expect(container.querySelectorAll('svg > g').length).toBeGreaterThan(TREE_SPOTS.length + 12);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('exposes buildings as buttons and selects with click and keyboard', async () => {
    const onSelect = vi.fn();
    const onMailbox = vi.fn();
    render(<TownMap scene={scene([building('biblioteca', 1)])} label="Mapa" onSelect={onSelect} onMailbox={onMailbox} />);
    const lib = screen.getByRole('button', { name: 'biblioteca label' });
    await userEvent.click(lib);
    expect(onSelect).toHaveBeenCalledWith('biblioteca');
    fireEvent.focus(lib);
    fireEvent.keyDown(lib, { key: 'Enter' });
    fireEvent.keyDown(lib, { key: ' ' });
    fireEvent.keyDown(lib, { key: 'a' });
    expect(onSelect).toHaveBeenCalledTimes(3);
    fireEvent.blur(lib);
    const mailbox = screen.getByRole('button', { name: 'Buzón: notas de tus visitas' });
    fireEvent.focus(mailbox);
    fireEvent.keyDown(mailbox, { key: 'Enter' });
    fireEvent.blur(mailbox);
    expect(onMailbox).toHaveBeenCalledTimes(1);
  });

  it('in arrange mode shows free plots and routes taps to slots', async () => {
    const onSlot = vi.fn();
    render(<TownMap scene={scene([building('biblioteca', 1)])} label="Mapa" arrange={{ selected: 'biblioteca', onSlot }} />);
    expect(screen.getByRole('button', { name: 'biblioteca label (seleccionado)' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'biblioteca label (seleccionado)' }));
    expect(onSlot).toHaveBeenCalledWith(1);
    const free = screen.getByRole('button', { name: 'Parcela libre 1' });
    fireEvent.focus(free);
    await userEvent.click(free);
    fireEvent.keyDown(free, { key: 'Enter' });
    fireEvent.blur(free);
    expect(onSlot).toHaveBeenCalledWith(0);
    expect(screen.getAllByRole('button', { name: /Parcela libre/ })).toHaveLength(8);
  });

  it('fades in freshly levelled buildings only and supports zoom', () => {
    const { container } = render(
      <TownMap scene={scene([building('biblioteca', 1), building('escuela', 2)])} label="Mapa" fresh={new Set(['escuela'])} zoomed onSelect={vi.fn()} />,
    );
    expect(container.querySelector('[data-building="escuela"]')?.getAttribute('class')).toContain('motion-safe:animate-fade-in');
    expect(container.querySelector('[data-building="biblioteca"]')?.getAttribute('class')).not.toContain('animate');
    expect(container.querySelector('svg')?.style.width).toBe('175%');
  });
});
