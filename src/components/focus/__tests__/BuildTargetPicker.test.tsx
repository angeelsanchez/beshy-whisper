import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({ isTwa: false }));
vi.mock('@/hooks/useIsTwa', () => ({ useIsTwa: () => mocks.isTwa }));

import BuildTargetPicker from '@/components/focus/BuildTargetPicker';
import { buildChoice } from '@/lib/build-targets';
import { makeTown } from '@/components/town/__tests__/fixtures';


function radio(name: string): HTMLInputElement {
  return screen.getByRole('radio', { name }) as HTMLInputElement;
}

beforeEach(() => {
  mocks.isTwa = false;
});

describe('BuildTargetPicker', () => {
  it('shows every building with its level and progress for Pro, and selects on tap', async () => {
    const onSelect = vi.fn();
    render(<BuildTargetPicker choice={buildChoice(makeTown('pro'))} selected="lectura" onSelect={onSelect} />);
    expect(screen.getByRole('group', { name: '¿Qué quieres construir?' })).toBeDefined();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(radio('Biblioteca').checked).toBe(true);
    expect(screen.getByText('Nivel 2 · faltan 9 h para el nivel 3')).toBeDefined();
    expect(screen.getByText('Escuela con campanario')).toBeDefined();
    expect(screen.getByText('Nivel máximo · las horas se guardan')).toBeDefined();
    expect(radio('Escuela').getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.queryByText('Plus')).toBeNull();
    await userEvent.click(radio('Taller'));
    expect(onSelect).toHaveBeenCalledWith('trabajo');
  });

  it('says when a building is at the top level of the plan', () => {
    render(<BuildTargetPicker choice={buildChoice(makeTown('plus'))} selected="otro" onSelect={vi.fn()} />);
    expect(screen.getAllByText('Nivel máximo de tu plan · las horas se guardan').length).toBeGreaterThan(0);
  });

  it('locks other districts for Base with a quiet Plus label and a pricing link outside the TWA', async () => {
    const onSelect = vi.fn();
    render(<BuildTargetPicker choice={buildChoice(makeTown('free', {}, { baseDistrict: 'estudio' }))} selected="estudio" onSelect={onSelect} />);
    expect(radio('Escuela').disabled).toBe(false);
    expect(radio('Biblioteca').disabled).toBe(true);
    expect(screen.getAllByText('Plus')).toHaveLength(4);
    expect(screen.getAllByText('Disponible en Plus')).toHaveLength(4);
    expect(screen.getByText('Con Plus puedes construir en todos los barrios.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe('/precios');
    expect(screen.queryByText(/Tu barrio será/)).toBeNull();
    await userEvent.click(radio('Biblioteca'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('hides the pricing link inside the TWA', () => {
    mocks.isTwa = true;
    render(<BuildTargetPicker choice={buildChoice(makeTown('free', {}, { baseDistrict: 'estudio' }))} selected="estudio" onSelect={vi.fn()} />);
    expect(screen.getByText('Con Plus puedes construir en todos los barrios.')).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('lets Base choose its first district and explains it in one line', () => {
    const town = makeTown('free', { minutesByKind: { lectura: 0, estudio: 0, trabajo: 0, creacion: 0, otro: 0 } });
    const { rerender } = render(<BuildTargetPicker choice={buildChoice(town)} selected="lectura" onSelect={vi.fn()} />);
    expect(screen.getAllByRole('radio').every((r) => !(r as HTMLInputElement).disabled)).toBe(true);
    expect(screen.getByText('Tu barrio será la biblioteca. Podrás cambiarlo en 7 días.')).toBeDefined();
    expect(screen.getAllByText('Solar · falta 1 h para el nivel 1')).toHaveLength(5);
    rerender(<BuildTargetPicker choice={buildChoice(town)} selected="trabajo" onSelect={vi.fn()} />);
    expect(screen.getByText('Tu barrio será el taller. Podrás cambiarlo en 7 días.')).toBeDefined();
  });

  it('shows the cards without progress when the town is unknown', () => {
    const { container } = render(<BuildTargetPicker choice={buildChoice(null)} selected="otro" onSelect={vi.fn()} />);
    expect(radio('Plaza').checked).toBe(true);
    expect(screen.queryByText(/Nivel|Solar/)).toBeNull();
    expect(container.querySelectorAll('svg[aria-hidden="true"]').length).toBeGreaterThanOrEqual(5);
  });

  it('keeps the minutes-based level visible for 90 minutes of study', () => {
    render(<BuildTargetPicker choice={buildChoice(makeTown('pro', { minutesByKind: { lectura: 0, estudio: 90, trabajo: 0, creacion: 0, otro: 0 } }))} selected="estudio" onSelect={vi.fn()} />);
    expect(screen.getByText('Aula al aire libre')).toBeDefined();
    expect(screen.getByText('Nivel 1 · faltan 3 h 30 min para el nivel 2')).toBeDefined();
  });
});
