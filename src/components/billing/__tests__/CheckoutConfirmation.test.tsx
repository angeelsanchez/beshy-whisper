import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  replace: vi.fn(),
  isTwa: false,
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/react', () => ({ useSession: () => ({ update: mocks.update }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('@/hooks/useIsTwa', () => ({ useIsTwa: () => mocks.isTwa }));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));

import CheckoutConfirmation, { AUTO_REDIRECT_MS, TODAY_PATH } from '@/components/billing/CheckoutConfirmation';
import { CONFIRM_ENDPOINT, POLL_INTERVAL_MS, POLL_TIMEOUT_MS } from '@/components/billing/useCheckoutConfirmation';

const SESSION_ID = 'cs_test_123';
const ACTIVE = { planCode: 'plus', status: 'active', currentPeriodEnd: '2026-11-21T10:00:00.000Z' };
const fetchMock = vi.fn();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function flush(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.isTwa = false;
  mocks.update.mockResolvedValue(null);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('CheckoutConfirmation', () => {
  it('shows a loading state while confirming', () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    expect(screen.getByRole('status')).toHaveTextContent('Confirmando tu suscripción…');
    expect(fetchMock).toHaveBeenCalledWith(
      CONFIRM_ENDPOINT,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ sessionId: SESSION_ID }) })
    );
  });

  it('confirms, refreshes the session plan and shows what the plan unlocks', async () => {
    fetchMock.mockResolvedValue(json(ACTIVE));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();

    expect(mocks.update).toHaveBeenCalledWith({ refreshEntitlements: true });
    expect(screen.getByRole('heading', { name: 'Ya tienes Plus' })).toBeInTheDocument();
    expect(screen.getByText(/Se renueva el 21 de noviembre de 2026/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Empezar' })).toHaveAttribute('href', TODAY_PATH);
    expect(screen.getByRole('link', { name: 'Ver tu pueblo' })).toHaveAttribute('href', '/pueblo');
  });

  it('auto-redirects to Hoy after six seconds', async () => {
    fetchMock.mockResolvedValue(json(ACTIVE));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();

    expect(screen.getByText(/Te llevamos a Hoy en 6 s/)).toBeInTheDocument();
    await advance(AUTO_REDIRECT_MS - 1);
    expect(mocks.replace).not.toHaveBeenCalled();
    await advance(1);
    expect(mocks.replace).toHaveBeenCalledWith(TODAY_PATH);
  });

  it('lets the user cancel the redirect and stay', async () => {
    fetchMock.mockResolvedValue(json(ACTIVE));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();

    fireEvent.click(screen.getByRole('button', { name: 'Quedarme aquí' }));
    expect(screen.queryByText(/Te llevamos a Hoy/)).not.toBeInTheDocument();
    await advance(AUTO_REDIRECT_MS * 2);
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('shows the trial end for a trialing plan and a plain line without a date', async () => {
    fetchMock.mockResolvedValueOnce(json({ ...ACTIVE, planCode: 'pro', status: 'trialing' }));
    const { unmount } = render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    expect(screen.getByRole('heading', { name: 'Ya tienes Pro' })).toBeInTheDocument();
    expect(screen.getByText(/Prueba hasta el 21 de noviembre de 2026/)).toBeInTheDocument();
    unmount();

    fetchMock.mockResolvedValueOnce(json({ ...ACTIVE, currentPeriodEnd: null }));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    expect(screen.getByText('Tu suscripción está activa.')).toBeInTheDocument();
  });

  it('still shows the plan if the session refresh fails', async () => {
    mocks.update.mockRejectedValue(new Error('offline'));
    fetchMock.mockResolvedValue(json(ACTIVE));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    expect(screen.getByRole('heading', { name: 'Ya tienes Plus' })).toBeInTheDocument();
    expect(mocks.logger.warn).toHaveBeenCalled();
  });

  it('polls every two seconds while pending, then shows the plan', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ pending: true }))
      .mockResolvedValueOnce(json({ error: 'slow down' }, 429))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(json({ error: 'boom' }, 500))
      .mockResolvedValueOnce(json(ACTIVE));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();

    expect(screen.getByRole('status')).toHaveTextContent('Estamos confirmando tu pago…');
    await advance(POLL_INTERVAL_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(screen.getByRole('status')).toHaveTextContent('Estamos confirmando tu pago…');
    await advance(POLL_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(screen.getByRole('heading', { name: 'Ya tienes Plus' })).toBeInTheDocument();
  });

  it('gives up polling after 30 seconds with a calm fallback to the profile', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ pending: true })));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await advance(POLL_TIMEOUT_MS);

    expect(fetchMock).toHaveBeenCalledTimes(POLL_TIMEOUT_MS / POLL_INTERVAL_MS);
    expect(screen.getByRole('heading', { name: /Tu pago se está procesando; te avisaremos/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a tu perfil' })).toHaveAttribute('href', '/profile');
    await advance(POLL_INTERVAL_MS * 5);
    expect(fetchMock).toHaveBeenCalledTimes(POLL_TIMEOUT_MS / POLL_INTERVAL_MS);
  });

  it('treats an unexpected success body as still pending', async () => {
    fetchMock.mockResolvedValueOnce(json({ planCode: 'gold' })).mockResolvedValueOnce(new Response('not json'));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    await advance(POLL_INTERVAL_MS);
    expect(screen.getByRole('status')).toHaveTextContent('Estamos confirmando tu pago…');
  });

  it.each([403, 404, 410, 400])('shows a calm error with a link to pricing on %i', async (status) => {
    fetchMock.mockResolvedValue(json({ error: 'x' }, status));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('No hemos podido confirmar este pago');
    expect(screen.getByRole('link', { name: 'Volver a precios' })).toHaveAttribute('href', '/precios');
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('asks a signed-out user to log in', async () => {
    fetchMock.mockResolvedValue(json({ error: 'No autorizado' }, 401));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Inicia sesión para ver tu suscripción');
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });

  it('fails without calling the API when there is no session id', () => {
    render(<CheckoutConfirmation sessionId={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('No hemos podido confirmar este pago');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never links to pricing inside the TWA', async () => {
    mocks.isTwa = true;
    fetchMock.mockResolvedValue(json({ error: 'x' }, 403));
    render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    expect(screen.queryByRole('link', { name: 'Volver a precios' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a tu perfil' })).toHaveAttribute('href', '/profile');
  });

  it('stops polling when unmounted', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ pending: true })));
    const { unmount } = render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    await flush();
    unmount();
    await advance(POLL_INTERVAL_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a confirmation that resolves after unmount', async () => {
    let resolve: (value: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise<Response>((r) => { resolve = r; }));
    const { unmount } = render(<CheckoutConfirmation sessionId={SESSION_ID} />);
    unmount();
    resolve(json(ACTIVE));
    await flush();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
