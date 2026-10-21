import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { Plan } from '@/lib/pricing';

const { mockUseSession, mockLoggerError } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockLoggerError: vi.fn(),
}));

vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));
vi.mock('@/lib/logger', () => ({ logger: { error: mockLoggerError, warn: vi.fn(), info: vi.fn() } }));

import PlanCta, { founderOfferRemaining, loginHref } from '../PlanCta';

const PRICE = { monthly: 5.99, semiannual: 29.99, annual: 39.99 };
const FREE: Plan = { code: 'free', name: 'Base', tagline: '', price: null, features: [] };
const PLUS: Plan = { code: 'plus', name: 'Plus', tagline: '', price: PRICE, features: [] };
const PRO: Plan = { code: 'pro', name: 'Pro', tagline: '', price: { monthly: 6.99, semiannual: 32.99, annual: 44.99 }, features: [] };

function founderOfferResponse(remaining: number) {
  return {
    ok: false,
    status: 409,
    json: () => Promise.resolve({ error: 'x', founderOfferAvailable: true, remaining }),
  };
}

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
    expect(screen.getByText('Eres miembro fundador: Pro de por vida')).toBeInTheDocument();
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

  describe('founder offer before paying', () => {
    it('opens the founder sheet instead of an error when checkout answers founderOfferAvailable', async () => {
      authenticated();
      mockFetch.mockResolvedValueOnce(founderOfferResponse(19));
      render(<PlanCta plan={PRO} interval="monthly" />);

      fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Pro' }));

      const sheet = await screen.findByRole('dialog', { name: 'Todavía puedes ser miembro fundador' });
      expect(sheet).toHaveTextContent('Publica tu primer whisper y tendrás Pro gratis de por vida (quedan 19 plazas).');
      expect(screen.getByRole('link', { name: 'Escribir mi primer whisper' })).toHaveAttribute('href', '/create');
      expect(screen.getByRole('link', { name: 'Escribir mi primer whisper' })).toHaveFocus();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(globalThis.location.href).toBe('');
      expect(screen.getByRole('button', { name: 'Suscribirme a Pro' })).not.toBeDisabled();
    });

    it('"Pagar igualmente" retries the checkout with the explicit acknowledgement and redirects', async () => {
      authenticated();
      mockFetch.mockResolvedValueOnce(founderOfferResponse(1));
      render(<PlanCta plan={PRO} interval="annual" />);

      fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Pro' }));
      expect(await screen.findByText(/queda 1 plaza/)).toBeInTheDocument();

      mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ url: 'https://checkout.stripe.com/ack' }) });
      fireEvent.click(screen.getByRole('button', { name: 'Pagar igualmente' }));

      await waitFor(() => expect(globalThis.location.href).toBe('https://checkout.stripe.com/ack'));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(mockFetch).toHaveBeenLastCalledWith('/api/billing/checkout', expect.objectContaining({
        body: JSON.stringify({ planCode: 'pro', interval: 'annual', acknowledgeFounderOffer: true }),
      }));
    });

    it('closes the sheet with Escape or the close button without paying', async () => {
      authenticated();
      mockFetch.mockResolvedValue(founderOfferResponse(5));
      render(<PlanCta plan={PLUS} interval="monthly" />);

      fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));
      await screen.findByRole('dialog');
      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));
      const sheet = await screen.findByRole('dialog');
      const [backdrop, closeButton] = screen.getAllByRole('button', { name: 'Cerrar' });
      expect(sheet).toContainElement(closeButton);
      fireEvent.click(closeButton);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));
      await screen.findByRole('dialog');
      fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' })[0]);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(backdrop).not.toBeInTheDocument();

      expect(mockFetch).toHaveBeenCalledTimes(3);
      expect(globalThis.location.href).toBe('');
    });

    it('keeps the "already subscribed" message for a 409 without the founder flag or with an unreadable body', async () => {
      authenticated();
      mockFetch.mockResolvedValueOnce({ ok: false, status: 409, json: () => Promise.reject(new Error('no body')) });
      render(<PlanCta plan={PLUS} interval="monthly" />);
      fireEvent.click(screen.getByRole('button', { name: 'Suscribirme a Plus' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes una suscripción activa');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});

describe('founderOfferRemaining', () => {
  it('reads the remaining slots only from a well-formed founder offer body', () => {
    expect(founderOfferRemaining({ founderOfferAvailable: true, remaining: 4 })).toBe(4);
    expect(founderOfferRemaining({ founderOfferAvailable: true, remaining: 0 })).toBeNull();
    expect(founderOfferRemaining({ founderOfferAvailable: true, remaining: '4' })).toBeNull();
    expect(founderOfferRemaining({ founderOfferAvailable: false, remaining: 4 })).toBeNull();
    expect(founderOfferRemaining({ error: 'Ya tienes una suscripción activa' })).toBeNull();
    expect(founderOfferRemaining(null)).toBeNull();
    expect(founderOfferRemaining('409')).toBeNull();
  });
});
