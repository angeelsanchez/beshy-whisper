import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InitiativeProGateSheet from '../InitiativeProGateSheet';
import { TWA_STORAGE_KEY } from '@/lib/twa';

afterEach(() => sessionStorage.clear());

describe('InitiativeProGateSheet', () => {
  it('explains the Pro feature and links to the pricing page', () => {
    render(<InitiativeProGateSheet onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Crear iniciativas es Pro' })).toBeInTheDocument();
    expect(screen.getByText(/hasta 3 activas/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
  });

  it('closes with the close button and with Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<InitiativeProGateSheet onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('InitiativeProGateSheet inside the TWA', () => {
  it('shows a neutral notice without link, prices or call to action', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    render(<InitiativeProGateSheet onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Crear iniciativas' })).toBeInTheDocument();
    expect(screen.getByText('Esta función es de Plus/Pro.')).toBeInTheDocument();
    expect(screen.getByText(/puedes unirte a todas las iniciativas/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ver planes|plan Pro/)).not.toBeInTheDocument();
  });

  it('still closes', async () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    const onClose = vi.fn();
    render(<InitiativeProGateSheet onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
