import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InitiativeManageBar from '../InitiativeManageBar';

describe('InitiativeManageBar', () => {
  it('calls onEdit from Editar', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<InitiativeManageBar ending={false} onEdit={onEdit} onEnd={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    expect(onEdit).toHaveBeenCalled();
  });

  it('asks for confirmation before ending', async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<InitiativeManageBar ending={false} onEdit={vi.fn()} onEnd={onEnd} />);

    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(onEnd).not.toHaveBeenCalled();
    expect(screen.getByText(/¿Terminar esta iniciativa\?/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sí, terminar' }));
    expect(onEnd).toHaveBeenCalled();
  });

  it('cancels the confirmation', async () => {
    const user = userEvent.setup();
    render(<InitiativeManageBar ending={false} onEdit={vi.fn()} onEnd={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
  });

  it('disables the confirmation buttons while ending', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<InitiativeManageBar ending={false} onEdit={vi.fn()} onEnd={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    rerender(<InitiativeManageBar ending onEdit={vi.fn()} onEnd={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Terminando...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });
});
