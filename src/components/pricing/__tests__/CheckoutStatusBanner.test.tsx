import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockUpdate } = vi.hoisted(() => ({ mockUpdate: vi.fn() }));
vi.mock('next-auth/react', () => ({ useSession: () => ({ update: mockUpdate }) }));

import CheckoutStatusBanner from '../CheckoutStatusBanner';

function setSearch(search: string): void {
  window.history.replaceState({}, '', `/precios${search}`);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('CheckoutStatusBanner', () => {
  it('renders nothing without a checkout param', () => {
    setSearch('');
    const { container } = render(<CheckoutStatusBanner />);
    expect(container).toBeEmptyDOMElement();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('thanks the user and refreshes the session plan after a successful checkout', async () => {
    setSearch('?checkout=success');
    render(<CheckoutStatusBanner />);
    expect(await screen.findByRole('status')).toHaveTextContent('Gracias');
    expect(mockUpdate).toHaveBeenCalledWith({ refreshEntitlements: true });
  });

  it('reassures the user nothing was charged when they cancel', async () => {
    setSearch('?checkout=cancelled');
    render(<CheckoutStatusBanner />);
    expect(await screen.findByRole('status')).toHaveTextContent('No se te ha cobrado nada');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('ignores unknown values', () => {
    setSearch('?checkout=hacked');
    const { container } = render(<CheckoutStatusBanner />);
    expect(container).toBeEmptyDOMElement();
  });
});
