import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BUILDING_IDS, MAX_BUILDING_LEVEL, TREE_SPOTS } from '@/data/town-buildings';
import type { SceneBuilding, TownScene } from '@/lib/town';
import TownMap from '@/components/town/TownMap';
import { makeDistrictPieces, makeTown } from './fixtures';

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
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('w-[175%]');
  });

  it('by default fills the mobile card width with the town, centred, and fits whole from sm', () => {
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(420);
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(343);
    const { container, rerender } = render(<TownMap scene={scene([building('biblioteca', 1)])} label="Mapa" />);
    const svgClass = container.querySelector('svg')?.getAttribute('class') ?? '';
    expect(svgClass).toContain('w-[123%]');
    expect(svgClass).toContain('sm:w-full');
    const scroller = screen.getByTestId('town-map-scroller');
    expect(scroller.className).toContain('-mx-3');
    expect(scroller.className).toContain('overflow-x-auto');
    expect(scroller.scrollLeft).toBe(38.5);
    scroller.scrollLeft = 0;
    rerender(<TownMap scene={scene([building('biblioteca', 1)])} label="Mapa" zoomed />);
    expect(scroller.scrollLeft).toBe(38.5);
    scrollWidth.mockRestore();
    clientWidth.mockRestore();
  });

  it('draws one piece per session around its building, with a manzana for older ones and nothing for hidden districts', () => {
    const town = makeTown('pro');
    const { container } = render(<TownMap scene={town.scene} label="Mapa" pieces={makeDistrictPieces()} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    const groups = [...svg.querySelectorAll(':scope > g[aria-hidden="true"]')];
    // 3 lectura + 24 estudio + 1 plaza piezas, 1 manzana de estudio; trabajo bloqueado no se dibuja.
    expect(groups.length).toBeGreaterThanOrEqual(29);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens the plaque of a piece that has one, with click and keyboard', async () => {
    const town = makeTown('pro');
    const onPiece = vi.fn();
    const { container } = render(<TownMap scene={town.scene} label="Mapa" pieces={makeDistrictPieces()} onPiece={onPiece} />);
    const buttons = container.querySelectorAll('[data-piece]');
    expect(buttons).toHaveLength(1);
    const plaque = screen.getByRole('button', { name: 'Casa de lectura mediana, 4 de octubre: ver placa' });
    await userEvent.click(plaque);
    fireEvent.focus(plaque);
    expect(plaque.querySelector('polygon')?.getAttribute('stroke')).toBe('currentColor');
    fireEvent.keyDown(plaque, { key: 'Enter' });
    fireEvent.blur(plaque);
    expect(onPiece).toHaveBeenCalledTimes(2);
    expect(onPiece.mock.calls[0][0]).toMatchObject({ id: 'piece-3', hasNote: true });
  });

  it('keeps pieces next to their building when the layout changes', () => {
    const town = makeTown('pro');
    const pieces = makeDistrictPieces().slice(0, 1);
    const html = (layoutScene: TownScene): string => {
      const { container, unmount } = render(<TownMap scene={layoutScene} label="Mapa" pieces={pieces} />);
      const out = (container.querySelector('svg')?.innerHTML ?? '').replace(/hatch-[a-zA-Z0-9]+/g, 'hatch');
      unmount();
      return out;
    };
    const moved = { ...town.scene, buildings: town.scene.buildings.map((b) => (b.id === 'biblioteca' ? { ...b, slot: 8 } : b)) };
    expect(html(town.scene)).toBe(html(town.scene));
    expect(html(moved)).not.toBe(html(town.scene));
  });
});
