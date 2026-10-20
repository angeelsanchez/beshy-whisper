import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InitiativeProGateSheet from '../InitiativeProGateSheet';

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
