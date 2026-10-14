import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockSignOut, mockLogger } = vi.hoisted(() => ({
  mockSignOut: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('next-auth/react', () => ({ signOut: mockSignOut }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import PrivacyPreferencesPanel from '../PrivacyPreferencesPanel';

interface FetchRoute {
  readonly status: number;
  readonly body?: unknown;
}

function jsonResponse({ status, body }: FetchRoute): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

function mockFetch(routes: {
  readonly requiresPassword?: boolean;
  readonly deleteResult?: FetchRoute;
}): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/user/settings' && !init?.method) {
      return jsonResponse({ status: 200, body: { defaultPostPrivacy: 'public' } });
    }
    if (url === '/api/user/settings') return jsonResponse({ status: 200, body: {} });
    if (url === '/api/user/account' && init?.method === 'DELETE') {
      return jsonResponse(routes.deleteResult ?? { status: 204 });
    }
    return jsonResponse({ status: 200, body: { requiresPassword: routes.requiresPassword ?? false } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function openSheet(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Eliminar mi cuenta' }));
  await screen.findByRole('dialog', { name: '¿Eliminar tu cuenta?' });
}

function deleteCalls(fetchMock: ReturnType<typeof vi.fn>): Array<[string, RequestInit]> {
  return fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'DELETE') as Array<
    [string, RequestInit]
  >;
}

describe('PrivacyPreferencesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders privacy options and the delete account entry point', async () => {
    mockFetch({});
    render(<PrivacyPreferencesPanel />);
    expect(await screen.findByRole('radio', { name: /Público/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('heading', { name: 'Eliminar mi cuenta' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('updates the default privacy', async () => {
    const fetchMock = mockFetch({});
    render(<PrivacyPreferencesPanel />);
    await userEvent.click(await screen.findByRole('radio', { name: /Privado/ }));
    await waitFor(() => expect(screen.getByRole('radio', { name: /Privado/ })).toHaveAttribute('aria-checked', 'true'));
    expect(fetchMock).toHaveBeenCalledWith('/api/user/settings', expect.objectContaining({ method: 'PATCH' }));
  });

  it('requires the literal word before enabling the delete button', async () => {
    mockFetch({});
    render(<PrivacyPreferencesPanel />);
    await openSheet();

    const submit = screen.getByRole('button', { name: 'Eliminar definitivamente' });
    expect(submit).toBeDisabled();

    const input = screen.getByLabelText('Escribe ELIMINAR para confirmar');
    await userEvent.type(input, 'eliminar');
    expect(submit).toBeDisabled();

    await userEvent.clear(input);
    await userEvent.type(input, 'ELIMINAR');
    expect(submit).toBeEnabled();
  });

  it('sends DELETE and signs out on success (Google user, no password)', async () => {
    const fetchMock = mockFetch({});
    render(<PrivacyPreferencesPanel />);
    await openSheet();

    expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Escribe ELIMINAR para confirmar'), 'ELIMINAR');
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }));

    await waitFor(() => expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: '/' }));
    const [[url, init]] = deleteCalls(fetchMock);
    expect(url).toBe('/api/user/account');
    expect(JSON.parse(String(init.body))).toEqual({ confirmation: 'ELIMINAR' });
  });

  it('asks credentials users for their password and shows server errors', async () => {
    const fetchMock = mockFetch({
      requiresPassword: true,
      deleteResult: { status: 403, body: { error: 'Contraseña incorrecta' } },
    });
    render(<PrivacyPreferencesPanel />);
    await openSheet();

    const passwordInput = await screen.findByLabelText('Contraseña');
    await userEvent.type(screen.getByLabelText('Escribe ELIMINAR para confirmar'), 'ELIMINAR');
    expect(screen.getByRole('button', { name: 'Eliminar definitivamente' })).toBeDisabled();

    await userEvent.type(passwordInput, 'mala');
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Contraseña incorrecta');
    expect(JSON.parse(String(deleteCalls(fetchMock)[0][1].body))).toEqual({ confirmation: 'ELIMINAR', password: 'mala' });
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('reveals the password field when the server asks for it', async () => {
    mockFetch({
      deleteResult: { status: 400, body: { error: 'Datos inválidos', details: { password: ['Introduce tu contraseña'] } } },
    });
    render(<PrivacyPreferencesPanel />);
    await openSheet();
    await userEvent.type(screen.getByLabelText('Escribe ELIMINAR para confirmar'), 'ELIMINAR');
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Introduce tu contraseña');
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
  });

  it('shows a generic error when the response has no body', async () => {
    mockFetch({ deleteResult: { status: 500 } });
    render(<PrivacyPreferencesPanel />);
    await openSheet();
    await userEvent.type(screen.getByLabelText('Escribe ELIMINAR para confirmar'), 'ELIMINAR');
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar la cuenta');
  });

  it('shows a connection error when the request fails', async () => {
    const fetchMock = mockFetch({});
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') throw new Error('offline');
      if (url === '/api/user/settings') return jsonResponse({ status: 200, body: { defaultPostPrivacy: 'public' } });
      throw new Error('offline');
    });
    render(<PrivacyPreferencesPanel />);
    await openSheet();
    await userEvent.type(screen.getByLabelText('Escribe ELIMINAR para confirmar'), 'ELIMINAR');
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Error de conexión');
    expect(mockLogger.warn).toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith('Error deleting account', { error: 'Error: offline' });
  });

  it('closes the sheet with Cancelar and with Escape', async () => {
    mockFetch({});
    render(<PrivacyPreferencesPanel />);
    await openSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openSheet();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
