import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/components/SupportForm', () => ({ default: () => <form aria-label="formulario de soporte" /> }));

import ContactForm from '@/components/ContactForm';

describe('ContactForm', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<ContactForm isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('wraps the real support form, links to /ayuda and shows no fake address', () => {
    render(<ContactForm isOpen onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Contactar soporte' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'formulario de soporte' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ayuda' })).toHaveAttribute('href', '/ayuda');
    expect(document.body.textContent).not.toContain('your@email.com');
  });

  it('closes with the button and with Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ContactForm isOpen onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    await user.keyboard('{Escape}');
    await user.keyboard('a');
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(<ContactForm isOpen={false} onClose={onClose} />);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
