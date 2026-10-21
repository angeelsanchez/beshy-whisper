import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FounderOfferSheet from '../FounderOfferSheet';

describe('FounderOfferSheet', () => {
  it('explains the free founder slot, warns about paying first and defaults to writing', () => {
    render(<FounderOfferSheet remaining={20} onClose={vi.fn()} onPayAnyway={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Todavía puedes ser miembro fundador' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/quedan 20 plazas.*Si pagas ahora, ya no podrás optar/);
    const write = screen.getByRole('link', { name: 'Escribir mi primer whisper' });
    expect(write).toHaveAttribute('href', '/create');
    expect(write).toHaveFocus();
  });

  it('calls onPayAnyway only from the secondary action', () => {
    const onPayAnyway = vi.fn();
    const onClose = vi.fn();
    render(<FounderOfferSheet remaining={2} onClose={onClose} onPayAnyway={onPayAnyway} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pagar igualmente' }));
    expect(onPayAnyway).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape, the backdrop and the close button, and stops listening once unmounted', () => {
    const onClose = vi.fn();
    const { unmount } = render(<FounderOfferSheet remaining={2} onClose={onClose} onPayAnyway={vi.fn()} />);
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    for (const button of screen.getAllByRole('button', { name: 'Cerrar' })) fireEvent.click(button);
    expect(onClose).toHaveBeenCalledTimes(3);
    unmount();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
