import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import LockedNote from '@/components/frogs/LockedNote';
import { TWA_STORAGE_KEY } from '@/lib/twa';

afterEach(() => sessionStorage.clear());

describe('LockedNote', () => {
  it('shows the message and a pricing link on the web', () => {
    render(<LockedNote message="El historial está en Plus." />);
    expect(screen.getByText('El historial está en Plus.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
  });

  it('shows only the message inside the TWA', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    render(<LockedNote message="El historial está en Plus." />);
    expect(screen.getByText('El historial está en Plus.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
