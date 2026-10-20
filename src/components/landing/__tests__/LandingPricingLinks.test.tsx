import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import LandingFooter from '@/components/landing/LandingFooter';
import CTASection from '@/components/landing/CTASection';
import { TWA_STORAGE_KEY } from '@/lib/twa';

afterEach(() => sessionStorage.clear());

describe('LandingFooter', () => {
  it('links to pricing on the web', () => {
    render(<LandingFooter />);
    expect(screen.getByRole('link', { name: 'Precios' })).toHaveAttribute('href', '/precios');
  });

  it('hides pricing inside the TWA and keeps the other links', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    render(<LandingFooter />);
    expect(screen.queryByRole('link', { name: 'Precios' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Modo invitado' })).toBeInTheDocument();
  });
});

describe('CTASection', () => {
  it('links to plans and prices on the web', () => {
    render(<CTASection />);
    expect(screen.getByRole('link', { name: 'Ver planes y precios' })).toHaveAttribute('href', '/precios');
  });

  it('hides the pricing link inside the TWA and keeps the sign-up links', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    render(<CTASection />);
    expect(screen.queryByRole('link', { name: 'Ver planes y precios' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crear cuenta gratis' })).toHaveAttribute('href', '/login');
  });
});
