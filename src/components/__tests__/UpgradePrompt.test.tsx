import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UpgradePrompt from '@/components/UpgradePrompt';
import { TWA_STORAGE_KEY } from '@/lib/twa';

afterEach(() => sessionStorage.clear());

describe('UpgradePrompt', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<UpgradePrompt open={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the server message and links to pricing', () => {
    render(<UpgradePrompt open onClose={vi.fn()} message="Tu plan permite hasta 3 hábitos activos." />);
    expect(screen.getByRole('dialog', { name: 'Esta función es de Plus/Pro' })).toBeInTheDocument();
    expect(screen.getByText('Tu plan permite hasta 3 hábitos activos.')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Ver planes' });
    expect(link).toHaveAttribute('href', '/precios');
    expect(link).toHaveFocus();
  });

  it('falls back to a generic message', () => {
    render(<UpgradePrompt open onClose={vi.fn()} />);
    expect(screen.getByText('Mejora tu plan para usar esta función.')).toBeInTheDocument();
  });

  it('closes with "Ahora no", the close icon, the backdrop and Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<UpgradePrompt open onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Ahora no' }));
    for (const button of screen.getAllByRole('button', { name: 'Cerrar' })) await user.click(button);
    await user.keyboard('{Escape}');
    await user.keyboard('a');

    expect(onClose).toHaveBeenCalledTimes(4);
  });
});

describe('UpgradePrompt with a specific title and secondary action', () => {
  it('uses the given title instead of the generic one', () => {
    render(<UpgradePrompt open onClose={vi.fn()} title="Has llegado a 3 hábitos activos" message="Tu plan permite 3 hábitos activos." />);
    expect(screen.getByRole('dialog', { name: 'Has llegado a 3 hábitos activos' })).toBeInTheDocument();
    expect(screen.queryByText('Esta función es de Plus/Pro')).not.toBeInTheDocument();
  });

  it('replaces "Ahora no" with the secondary action; the close icon still closes', async () => {
    const onClose = vi.fn();
    const onDraft = vi.fn();
    const user = userEvent.setup();
    render(<UpgradePrompt open onClose={onClose} secondaryAction={{ label: 'Guardar como borrador', onClick: onDraft }} />);

    expect(screen.queryByRole('button', { name: 'Ahora no' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar como borrador' }));
    expect(onDraft).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getAllByRole('button', { name: 'Cerrar' })[1]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('UpgradePrompt inside the TWA', () => {
  const enterTwa = (): void => sessionStorage.setItem(TWA_STORAGE_KEY, '1');

  it('shows only the neutral notice, without link or server text', () => {
    enterTwa();
    render(<UpgradePrompt open onClose={vi.fn()} message="Mejora tu plan a Pro para crear más hábitos." />);
    expect(screen.getByRole('dialog', { name: 'Esta función es de Plus/Pro.' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/Mejora tu plan/)).not.toBeInTheDocument();
    expect(screen.queryByText('Ver planes')).not.toBeInTheDocument();
  });

  it('only offers closing, focuses the close button and closes with Escape', async () => {
    enterTwa();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<UpgradePrompt open onClose={onClose} />);
    expect(screen.getAllByRole('button').every(button => button.getAttribute('aria-label') === 'Cerrar' || button.textContent === 'Cerrar')).toBe(true);
    const closeButtons = screen.getAllByRole('button', { name: 'Cerrar' });
    expect(closeButtons.some(button => button === document.activeElement)).toBe(true);
    await user.keyboard('{Escape}');
    await user.click(closeButtons[closeButtons.length - 1]);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
