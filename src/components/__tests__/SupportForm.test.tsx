import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  status: 'unauthenticated' as string,
  execute: vi.fn() as ReturnType<typeof vi.fn> | undefined,
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: mocks.status, data: null }) }));
vi.mock('react-google-recaptcha-v3', () => ({
  GoogleReCaptchaProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useGoogleReCaptcha: () => ({ executeRecaptcha: mocks.execute }),
}));
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));

import SupportForm from '@/components/SupportForm';

const mockFetch = vi.fn();

function respond(status: number, body: unknown): void {
  mockFetch.mockResolvedValueOnce({ ok: status < 400, status, json: () => Promise.resolve(body) });
}

function sentBody(): Record<string, unknown> {
  return JSON.parse(mockFetch.mock.calls[0][1].body);
}

describe('SupportForm', () => {
  beforeEach(() => {
    mocks.status = 'unauthenticated';
    mocks.execute = vi.fn().mockResolvedValue('recaptcha-token');
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('never shows a placeholder address and tells when we answer', () => {
    render(<SupportForm />);
    expect(document.body.textContent).not.toContain('your@email.com');
    expect(screen.getByText('Te responderemos por email en 48 h laborables.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('offers every category, including withdrawal', () => {
    render(<SupportForm />);
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Pagos y suscripción', 'Algo no funciona', 'Privacidad y datos', 'Desistimiento (14 días)', 'Otra consulta']);
  });

  it('guest: requires an email and POSTs everything to /api/support', async () => {
    const user = userEvent.setup();
    respond(201, { ok: true });
    const onSent = vi.fn();
    render(<SupportForm initialCategory="withdrawal" onSent={onSent} />);
    expect(screen.getByLabelText('Tu email')).toBeRequired();
    await user.type(screen.getByLabelText('Tu email'), ' ana@example.com ');
    await user.type(screen.getByLabelText('Mensaje'), 'Quiero desistir');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Mensaje enviado.');
    expect(mockFetch).toHaveBeenCalledWith('/api/support', expect.objectContaining({ method: 'POST' }));
    expect(sentBody()).toEqual({ category: 'withdrawal', message: 'Quiero desistir', token: 'recaptcha-token', email: 'ana@example.com' });
    expect(mocks.execute).toHaveBeenCalledWith('support');
    expect(onSent).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Escribir otro mensaje' }));
    expect(screen.getByLabelText('Mensaje')).toHaveValue('');
  });

  it('signed in: hides the email field and sends no email', async () => {
    mocks.status = 'authenticated';
    const user = userEvent.setup();
    respond(201, { ok: true });
    render(<SupportForm />);
    expect(screen.queryByLabelText('Tu email')).toBeNull();
    expect(screen.getByText('Te responderemos al email de tu cuenta.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Tema'), 'billing');
    await user.type(screen.getByLabelText('Mensaje'), 'Cobro doble');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await screen.findByRole('status');
    expect(sentBody()).toEqual({ category: 'billing', message: 'Cobro doble', token: 'recaptcha-token' });
  });

  it('shows the server error and keeps the message', async () => {
    mocks.status = 'authenticated';
    const user = userEvent.setup();
    respond(429, { error: 'Has enviado varios mensajes seguidos. Inténtalo dentro de una hora.' });
    render(<SupportForm />);
    await user.type(screen.getByLabelText('Mensaje'), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Inténtalo dentro de una hora.');
    expect(screen.getByLabelText('Mensaje')).toHaveValue('Hola');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('falls back to a generic error on non-JSON errors and network failures', async () => {
    mocks.status = 'authenticated';
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce({ ok: false, status: 502, json: () => Promise.reject(new Error('html')) });
    render(<SupportForm />);
    await user.type(screen.getByLabelText('Mensaje'), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo enviar el mensaje. Inténtalo de nuevo.');

    respond(400, { nope: true });
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo enviar el mensaje.');

    mockFetch.mockRejectedValueOnce('offline');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await waitFor(() => expect(mocks.logger.error).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo enviar el mensaje.');
  });

  it('sends a placeholder token when reCAPTCHA is missing or throws (server decides)', async () => {
    mocks.status = 'authenticated';
    mocks.execute = undefined;
    const user = userEvent.setup();
    respond(201, { ok: true });
    const { unmount } = render(<SupportForm />);
    await user.type(screen.getByLabelText('Mensaje'), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await screen.findByRole('status');
    expect(sentBody().token).toBe('unavailable');
    unmount();

    mockFetch.mockReset();
    mocks.execute = vi.fn().mockRejectedValue(new Error('blocked'));
    respond(201, { ok: true });
    render(<SupportForm />);
    await user.type(screen.getByLabelText('Mensaje'), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await screen.findByRole('status');
    expect(sentBody().token).toBe('unavailable');
    expect(mocks.logger.warn).toHaveBeenCalled();

    mockFetch.mockReset();
    mocks.execute = vi.fn().mockRejectedValue('blocked');
    respond(201, { ok: true });
    await user.click(screen.getByRole('button', { name: 'Escribir otro mensaje' }));
    await user.type(screen.getByLabelText('Mensaje'), 'Otra');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await screen.findByRole('status');
    expect(sentBody().token).toBe('unavailable');
  });

  it('shows the real support email as a mailto when configured', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPPORT_EMAIL', 'soporte@beshy.es');
    render(<SupportForm />);
    expect(screen.getByRole('link', { name: 'soporte@beshy.es' })).toHaveAttribute('href', 'mailto:soporte@beshy.es');
  });

  it('disables the button while sending', async () => {
    mocks.status = 'authenticated';
    const user = userEvent.setup();
    let resolve: (v: unknown) => void = () => undefined;
    mockFetch.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    render(<SupportForm />);
    await user.type(screen.getByLabelText('Mensaje'), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('button', { name: 'Enviando…' })).toBeDisabled();
    resolve({ ok: true, status: 201, json: () => Promise.resolve({ ok: true }) });
    await screen.findByRole('status');
  });
});
