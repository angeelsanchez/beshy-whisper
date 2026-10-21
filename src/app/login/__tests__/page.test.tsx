import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const { mockSignIn, mockReplace, mockPrefetch, mockExecuteRecaptcha } = vi.hoisted(() => ({
  mockSignIn: vi.fn(),
  mockReplace: vi.fn(),
  mockPrefetch: vi.fn(),
  mockExecuteRecaptcha: vi.fn(),
}));

vi.mock('next-auth/react', () => ({ signIn: mockSignIn }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, prefetch: mockPrefetch, push: vi.fn() }),
}));
vi.mock('react-google-recaptcha-v3', () => ({
  GoogleReCaptchaProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useGoogleReCaptcha: () => ({ executeRecaptcha: mockExecuteRecaptcha }),
}));
vi.mock('@/components/PasswordStrengthIndicator', () => ({ default: () => null }));

import LoginPage from '../page';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: () => Promise.resolve(body) } as Response;
}

async function submitLogin(): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'ana@example.com');
  await user.type(screen.getByLabelText('Contraseña'), 'secret-password');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState(null, '', '/login');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginPage — credentials login', () => {
  it('goes straight to the feed with a client navigation, without reCAPTCHA or a lockout pre-check', async () => {
    mockSignIn.mockResolvedValue({ error: null, ok: true });
    render(<LoginPage />);

    await submitLogin();

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/feed'));
    expect(mockSignIn).toHaveBeenCalledWith('credentials', {
      redirect: false,
      email: 'ana@example.com',
      password: 'secret-password',
    });
    expect(mockExecuteRecaptcha).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('prefetches the post-login destination while the form is shown', () => {
    render(<LoginPage />);
    expect(mockPrefetch).toHaveBeenCalledWith('/feed');
  });

  it('honours a safe callbackUrl', async () => {
    window.history.replaceState(null, '', '/login?callbackUrl=%2Fprecios%3Finterval%3Dyear');
    mockSignIn.mockResolvedValue({ error: null, ok: true });
    render(<LoginPage />);

    await submitLogin();

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/precios?interval=year'));
  });

  it('ignores an external callbackUrl', async () => {
    window.history.replaceState(null, '', '/login?callbackUrl=https%3A%2F%2Fevil.example');
    mockSignIn.mockResolvedValue({ error: null, ok: true });
    render(<LoginPage />);

    await submitLogin();

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/feed'));
  });

  it('shows "Entrando…" and disables the button while signing in', async () => {
    mockSignIn.mockReturnValue(new Promise(() => {}));
    render(<LoginPage />);

    await submitLogin();

    const button = await screen.findByRole('button', { name: 'Entrando…' });
    expect(button).toBeDisabled();
  });

  it('shows the credentials error when the account is not locked', async () => {
    mockSignIn.mockResolvedValue({ error: 'CredentialsSignin', ok: false });
    fetchMock.mockResolvedValue(jsonResponse({ locked: false, remainingSeconds: 0 }));
    render(<LoginPage />);

    await submitLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas');
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/check-lockout', expect.objectContaining({ method: 'POST' }));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('starts the cooldown after a failed attempt when the server reports a lockout', async () => {
    mockSignIn.mockResolvedValue({ error: 'CredentialsSignin', ok: false });
    fetchMock.mockResolvedValue(jsonResponse({ locked: true, remainingSeconds: 90 }));
    render(<LoginPage />);

    await submitLogin();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled());
    expect(await screen.findByRole('alert', {}, { timeout: 2500 })).toHaveTextContent('Demasiados intentos. Espera 1:');
  });

  it('falls back to the credentials error when the lockout check fails', async () => {
    mockSignIn.mockResolvedValue({ error: 'CredentialsSignin', ok: false });
    fetchMock.mockResolvedValue(jsonResponse({}, false));
    render(<LoginPage />);

    await submitLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas');
  });

  it('uses a generic message for unknown auth errors', async () => {
    mockSignIn.mockResolvedValue({ error: 'Weird', ok: false });
    fetchMock.mockResolvedValue(jsonResponse({ locked: false, remainingSeconds: 0 }));
    render(<LoginPage />);

    await submitLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Ha ocurrido un error al iniciar sesión');
  });
});

describe('LoginPage — Google', () => {
  it('sends Google logins back to the feed by default', async () => {
    mockSignIn.mockResolvedValue(undefined);
    render(<LoginPage />);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Continuar con Google' }));

    expect(mockSignIn).toHaveBeenCalledWith('google', { callbackUrl: '/feed' });
  });
});

describe('LoginPage — register', () => {
  async function fillRegister(): Promise<void> {
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Registrar' }));
    await user.type(screen.getByLabelText('Email'), 'nuevo@example.com');
    await user.type(screen.getByLabelText('Contraseña'), 'Str0ng!Passw0rd');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'Str0ng!Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Registrar' }));
  }

  it('still runs reCAPTCHA and sends its token when registering', async () => {
    mockExecuteRecaptcha.mockResolvedValue('captcha-token');
    fetchMock.mockResolvedValue(jsonResponse({ message: 'ok', bsy_id: 'BSY099' }));
    render(<LoginPage />);

    await fillRegister();

    expect(await screen.findByRole('status')).toHaveTextContent('Tu identificador es BSY099');
    expect(mockExecuteRecaptcha).toHaveBeenCalledWith('login_register');
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body)) as Record<string, string>;
    expect(body.token).toBe('captcha-token');
  });

  it('does not call reCAPTCHA when the passwords do not match', async () => {
    render(<LoginPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Registrar' }));
    await user.type(screen.getByLabelText('Email'), 'nuevo@example.com');
    await user.type(screen.getByLabelText('Contraseña'), 'Str0ng!Passw0rd');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'Different!Pass1');
    await user.click(screen.getByRole('button', { name: 'Registrar' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockExecuteRecaptcha).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the server password error', async () => {
    mockExecuteRecaptcha.mockResolvedValue('captcha-token');
    fetchMock.mockResolvedValue(jsonResponse({ errors: { password: ['Contraseña filtrada'] } }, false));
    render(<LoginPage />);

    await fillRegister();

    expect(await screen.findByRole('alert')).toHaveTextContent('Contraseña filtrada');
  });

  it('shows the server message when registration fails', async () => {
    mockExecuteRecaptcha.mockResolvedValue('captcha-token');
    fetchMock.mockResolvedValue(jsonResponse({ message: 'User already exists' }, false));
    render(<LoginPage />);

    await fillRegister();

    expect(await screen.findByRole('alert')).toHaveTextContent('User already exists');
  });
});
