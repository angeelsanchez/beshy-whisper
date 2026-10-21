import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TownSettingsPanel from '@/components/town/TownSettingsPanel';
import { makeTown } from './fixtures';

describe('TownSettingsPanel', () => {
  it('Base: chooses a district, shows Pro locks for name and layout', async () => {
    const onPatch = vi.fn();
    render(<TownSettingsPanel town={makeTown('free')} busy={false} onPatch={onPatch} onArrange={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText('Tu barrio'), 'creacion');
    expect(onPatch).toHaveBeenCalledWith({ baseDistrict: 'creacion' });
    expect(screen.getByText('En Base se ve un barrio. Puedes cambiarlo una vez por semana.')).toBeDefined();
    expect(screen.getByText('Poner nombre a tu pueblo está en Pro.')).toBeDefined();
    expect(screen.getByText('Colocar los edificios a tu gusto está en Pro.')).toBeDefined();
    expect(screen.queryByLabelText('Nombre del pueblo')).toBeNull();
    const visits = screen.getByRole('switch', { name: 'Visitas' });
    expect(visits.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Tus amigos con follow mutuo podrán ver tu pueblo y dejarte una nota.')).toBeDefined();
    await userEvent.click(visits);
    expect(onPatch).toHaveBeenCalledWith({ visitsEnabled: true });
    await userEvent.selectOptions(screen.getByLabelText('Día de descanso'), '0');
    expect(onPatch).toHaveBeenCalledWith({ restWeekday: 0 });
  });

  it('Base: disables the district picker during the cooldown', () => {
    const changed = new Date(Date.now() - 60_000).toISOString();
    render(<TownSettingsPanel town={makeTown('free', {}, { baseDistrict: 'otro', baseDistrictChangedAt: changed, restWeekday: 3 })} busy={false} onPatch={vi.fn()} onArrange={vi.fn()} />);
    expect((screen.getByLabelText('Tu barrio') as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByText(/Podrás cambiarlo a partir del/)).toBeDefined();
    expect((screen.getByLabelText('Día de descanso') as HTMLSelectElement).value).toBe('3');
  });

  it('Pro: names the town, clears it and opens arrange mode; no district picker', async () => {
    const onPatch = vi.fn();
    const onArrange = vi.fn();
    render(<TownSettingsPanel town={makeTown('pro', {}, { name: 'Villa' })} busy={false} onPatch={onPatch} onArrange={onArrange} />);
    expect(screen.queryByLabelText('Tu barrio')).toBeNull();
    const input = screen.getByLabelText('Nombre del pueblo');
    await userEvent.clear(input);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(onPatch).toHaveBeenCalledWith({ name: null });
    await userEvent.type(input, 'Tintaverde');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(onPatch).toHaveBeenCalledWith({ name: 'Tintaverde' });
    await userEvent.selectOptions(screen.getByLabelText('Día de descanso'), 'none');
    expect(onPatch).toHaveBeenCalledWith({ restWeekday: null });
    await userEvent.click(screen.getByRole('button', { name: 'Colocar edificios' }));
    expect(onArrange).toHaveBeenCalled();
  });
});
