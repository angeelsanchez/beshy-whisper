import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { Plan } from '@/lib/pricing';

const { mockUseSession, mockLoggerError } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockLoggerError: vi.fn(),
}));

vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));
vi.mock('@/lib/logger', () => ({ logger: { error: mockLoggerError, warn: vi.fn(), info: vi.fn() } }));

import PlanCta, { loginHref } from '../PlanCta';

const PRICE = { monthly: 5.99, semiannual: 29.99, annual: 39.99 };
const FREE: Plan = { code: 'free', name: 'Base', tagline: '', price: null, features: [] };
const PLUS: Plan = { code: 'plus', name: 'Plus', tagline: '', price: PRICE, features: [] };

function authenticated(overrides: Record<string, unknown> = {}) {
  mockUseSession.mockReturnValue({
    status: 'authenticated',
    data: { user: { id: 'u1', plan: 'free', isFounder: false, ...overrides } },
  });
}

const mockFetch = vi.fn();
const originalLocation = globalThis.location;

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { ...originalLocation, href: '' } });
});

describe('loginHref', () => {
  it('sends the user back to the pricing page with the chosen interval', () => {
    expect(loginHref('semiannual')).toBe('/login?callbackUrl=%2Fprecios%3Finterval%3Dsemiannual');
  });
});

describe('PlanCta', () => {
  it('shows a disabled placeholder while the session loads', () => {
    mockUseSession.mockReturnValue({ status: 'loading', data: null });
    render(<PlanCta plan={PLUS} interval="monthly" />);
    expect(screen.getByRole('button', { name: 'Cargando…' })).toBeDisabled();
  });

  it('links anonymous visitors to login, returning to pricing for paid plans', () => {
    mockUseSession.mockReturnValue({ status: 'unauthenticated', data: null });
    const { rerender } = render(<PlanCta plan={PLUS} interval="annual" />);
    expect(screen.getByRole('link')).toHaveAttribute('href', loginHref('annual'));

    rerender(<PlanCta plan={FREE} interval="annual" />);
    expect(screen.getByRole('link', { name: 'Empezar gratis' })).toHaveAttribute('href', '/login');
  });

  it('sends signed-in users on the free card to the app instead of login', () => {
    authenticated();
    render(<PlanCta plan={FREE} interval="monthly" />);
    expect(screen.getByRole('link', { name: 'Ir a la app' })).toHaveAttribute('href', '/feed');
  });

  it('does not offer checkout to founders', () => {
    authenticated({ isFounder: true, plan: 'pro' });
    render(<PlanCta plan={PLUS} interval="monthly" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(/fundador/i)).toBeInTheDocument();
  });

  it('starts a Stripe checkout for the chosen plan and interval and redirects', async () => {
    authenticated();
    mockFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({ url: 'https://checkout.stripe.com/c' }) });
    render(<PlanCta plan={PLUS} interval="semiannual" />);

    fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));

    await waitFor(() => expect(globalThis.location.href).toBe('https://checkout.stripe.com/c'));
    expect(mockFetch).toHaveBeenCalledWith('/api/billing/checkout', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ planCode: 'plus', interval: 'semiannual' }),
    }));
    expect(screen.queryByText('Gestionar suscripción')).toBeNull();
  });

  it('explains a 409 and lets paying users open the billing portal', async () => {
    authenticated({ plan: 'plus' });
    mockFetch.mockResolvedValueOnce({ ok: false, status: 409 });
    render(<PlanCta plan={PLUS} interval="monthly" />);

    fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes una suscripción activa');

    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ url: 'https://billing.stripe.com/p' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Gestionar suscripción' }));
    await waitFor(() => expect(globalThis.location.href).toBe('https://billing.stripe.com/p'));
    expect(mockFetch).toHaveBeenLastCalledWith('/api/billing/portal', expect.objectContaining({ body: undefined }));
  });

  it('shows a generic error for unknown statuses, missing urls and network failures', async () => {
    authenticated();
    render(<PlanCta plan={PLUS} interval="monthly" />);
    const button = () => screen.getByRole('button', { name: /Suscribirme a Plus/ });

    mockFetch.mockResolvedValueOnce({ ok: false, status: 500 });
    fireEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir el pago');

    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) });
    fireEvent.click(button());
    await waitFor(() => expect(button()).not.toBeDisabled());
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo abrir el pago');

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(button());
    await waitFor(() => expect(mockLoggerError).toHaveBeenCalledWith('Billing redirect failed', { detail: 'offline' }));
  });

  it('maps 503 to a "payments not available yet" message', async () => {
    authenticated();
    mockFetch.mockResolvedValue({ ok: false, status: 503 });
    render(<PlanCta plan={PLUS} interval="monthly" />);
    fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('todavía no están disponibles');
  });
});
