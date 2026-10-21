import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
const { mockUpdate } = vi.hoisted(() => ({ mockUpdate: vi.fn() }));
vi.mock('next-auth/react', () => ({ useSession: () => ({ update: mockUpdate }) }));

import PlanStatusCard from '@/components/PlanStatusCard';

const fetchMock = vi.fn();

const SUMMARY = {
  planCode: 'plus',
  isFounder: false,
  status: 'active',
  trialEnd: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  hasStripeCustomer: true,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function routeFetch(handlers: Record<string, () => Response | Promise<Response>>): void {
  fetchMock.mockImplementation((url: string) => {
    const handler = handlers[url];
    return handler ? Promise.resolve(handler()) : Promise.reject(new Error(`unexpected ${url}`));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('PlanStatusCard', () => {
  it('shows a loading state, then the plan and its status', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard />);
    expect(screen.getByText('Cargando…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    expect(screen.getByText('Activo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gestionar suscripción' })).toBeInTheDocument();
  });

  it('links to pricing when there is no Stripe customer', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse({ ...SUMMARY, planCode: 'free', status: 'none', hasStripeCustomer: false }) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'Base' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
    expect(screen.queryByRole('button', { name: 'Gestionar suscripción' })).not.toBeInTheDocument();
  });

  it('tells a not-yet-activated user they can still be a founder and links to the first whisper', async () => {
    routeFetch({
      '/api/user/plan': () =>
        jsonResponse({ ...SUMMARY, planCode: 'free', status: 'none', hasStripeCustomer: false, founderOffer: { remaining: 7 } }),
    });
    render(<PlanStatusCard />);
    const link = await screen.findByRole('link', { name: 'Escribir mi primer whisper' });
    expect(link).toHaveAttribute('href', '/create');
    expect(link.closest('p')).toHaveTextContent(
      'Todavía puedes ser miembro fundador: publica tu primer whisper y tendrás Pro gratis de por vida (quedan 7 plazas).',
    );
    expect(screen.getByRole('link', { name: 'Ver planes' })).toBeInTheDocument();
  });

  it('shows no founder line when the offer does not apply', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse({ ...SUMMARY, founderOffer: null }) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    expect(screen.queryByText(/Todavía puedes ser miembro fundador/)).not.toBeInTheDocument();
  });

  it('does not send founders to the pricing page and words their status neutrally', async () => {
    routeFetch({
      '/api/user/plan': () =>
        jsonResponse({ ...SUMMARY, planCode: 'pro', isFounder: true, hasStripeCustomer: false, founderOffer: null }),
    });
    render(<PlanStatusCard />);
    expect(await screen.findByText('Miembro fundador: Pro de por vida')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver planes' })).not.toBeInTheDocument();
  });

  it('degrades when the plan cannot load', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse({ error: 'x' }, 500) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'No disponible' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toBeInTheDocument();
    expect(mockLogger.warn).toHaveBeenCalled();
  });

  it('opens the billing portal', async () => {
    const original = globalThis.location;
    Object.defineProperty(globalThis, 'location', { value: { href: '' }, writable: true, configurable: true });
    routeFetch({
      '/api/user/plan': () => jsonResponse(SUMMARY),
      '/api/billing/portal': () => jsonResponse({ url: 'https://billing.stripe.com/p/1' }),
    });
    render(<PlanStatusCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Gestionar suscripción' }));
    await waitFor(() => expect(globalThis.location.href).toBe('https://billing.stripe.com/p/1'));
    expect(fetchMock).toHaveBeenCalledWith('/api/billing/portal', { method: 'POST' });
    Object.defineProperty(globalThis, 'location', { value: original, writable: true, configurable: true });
  });

  it.each([
    ['an error status', () => jsonResponse({}, 404)],
    ['a missing url', () => jsonResponse({})],
  ])('shows an error when the portal returns %s', async (_label, portal) => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY), '/api/billing/portal': portal });
    render(<PlanStatusCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Gestionar suscripción' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir la gestión de la suscripción.');
  });

  it('downloads my data as a file', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    routeFetch({
      '/api/user/plan': () => jsonResponse(SUMMARY),
      '/api/user/export': () =>
        new Response('{"a":1}', { status: 200, headers: { 'Content-Disposition': 'attachment; filename="d.json"' } }),
    });
    render(<PlanStatusCard />);
    await userEvent.click(screen.getByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Tus datos se han descargado en JSON.');
    expect(click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
  });

  it.each([
    [429, 'Ya has descargado tus datos hace un momento. Inténtalo en un minuto.'],
    [500, 'Algo ha fallado. Inténtalo de nuevo.'],
  ])('explains a %i from the export', async (status, message) => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY), '/api/user/export': () => jsonResponse({}, status) });
    render(<PlanStatusCard />);
    await userEvent.click(screen.getByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('logs and shows a generic error when the request throws', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard />);
    await userEvent.click(screen.getByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo ha fallado. Inténtalo de nuevo.');
    expect(mockLogger.error).toHaveBeenCalledWith('Plan card action failed', expect.objectContaining({ kind: 'export' }));
  });

  it('ignores the plan request when unmounted early', () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })
    );
    const { unmount } = render(<PlanStatusCard />);
    unmount();
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });
});

describe('PlanStatusCard inside the TWA', () => {
  beforeEach(() => sessionStorage.setItem('bsy_twa', '1'));

  it('shows the plan with the neutral line instead of the manage button', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    expect(screen.getByText('Activo')).toBeInTheDocument();
    expect(screen.getByText('Tu suscripción está activa.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gestionar suscripción' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/billing/portal', expect.anything());
  });

  it('does not link to pricing for a free plan and adds no subscription line', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse({ ...SUMMARY, planCode: 'free', status: 'none', hasStripeCustomer: false }) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'Base' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/gestiona desde la web/)).not.toBeInTheDocument();
    expect(screen.queryByText('Ver planes')).not.toBeInTheDocument();
  });

  it('keeps the plan card without links when the plan cannot load', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse({ error: 'x' }, 500) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'No disponible' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('drops the payment reminder wording of a past_due status', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse({ ...SUMMARY, status: 'past_due' }) });
    render(<PlanStatusCard />);
    expect(await screen.findByText('Pago pendiente')).toBeInTheDocument();
    expect(screen.queryByText(/método de pago/)).not.toBeInTheDocument();
  });

  it('still lets the user download their data', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('button', { name: 'Descargar mis datos' })).toBeInTheDocument();
  });
});

describe('PlanStatusCard showDataExport', () => {
  it('hides the export button when asked to', async () => {
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard showDataExport={false} />);
    expect(await screen.findByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descargar mis datos' })).not.toBeInTheDocument();
  });
});

describe('PlanStatusCard after the Stripe portal', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('refreshes the session plan once on ?billing=updated and cleans the URL', async () => {
    window.history.replaceState({}, '', '/profile?billing=updated&tab=1');
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({ refreshEntitlements: true });
    expect(window.location.search).toBe('?tab=1');
  });

  it('does not refresh the session on a normal visit', async () => {
    window.history.replaceState({}, '', '/profile?billing=other');
    routeFetch({ '/api/user/plan': () => jsonResponse(SUMMARY) });
    render(<PlanStatusCard />);
    expect(await screen.findByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
