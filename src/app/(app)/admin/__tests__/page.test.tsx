import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Objetos estables: el efecto de carga depende de session y router.
const { mockOrder, mockSelect, sessionValue, routerValue } = vi.hoisted(() => ({
  mockOrder: vi.fn(),
  mockSelect: vi.fn(),
  sessionValue: { data: { user: { id: 'admin-id', role: 'admin' } }, status: 'authenticated' },
  routerValue: { push: () => undefined },
}));

vi.mock('next-auth/react', () => ({ useSession: () => sessionValue }));
vi.mock('next/navigation', () => ({ useRouter: () => routerValue }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: (columns: string) => { mockSelect(columns); return { order: () => ({ overrideTypes: mockOrder }) }; } }) },
}));
vi.mock('@/components/AdminConfigPanel', () => ({ default: () => null }));
vi.mock('@/components/AdminSubscriptionsPanel', () => ({ default: () => null }));
vi.mock('@/components/AdminValidationPanel', () => ({ default: () => null }));
vi.mock('@/components/AdminAffiliatesPanel', () => ({ default: () => null }));
vi.mock('@/components/AdminReportsPanel', () => ({ default: () => null }));

import AdminPage from '../page';

const ENTRY_ID = '22222222-2222-4222-8222-222222222222';
const CHALLENGE_ID = '33333333-3333-4333-8333-333333333333';

const entry = {
  id: ENTRY_ID,
  user_id: null,
  nombre: 'Invitada',
  mensaje: 'Un whisper',
  fecha: '2026-10-20T10:00:00Z',
  franja: 'DIA',
  guest: true,
};
const challenge = {
  id: CHALLENGE_ID,
  title: 'Reto de prueba',
  description: 'd',
  theme: null,
  start_date: '2026-10-20',
  end_date: '2026-10-27',
  is_active: true,
  created_at: '2026-10-20T00:00:00Z',
};

const jsonResponse = (body: unknown, ok = true): Response =>
  ({ ok, json: async () => body }) as unknown as Response;

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stubFetch(overrides: Record<string, Handler>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const handler = overrides[key];
    if (handler) return Promise.resolve(handler(url, init));
    if (url === '/api/challenges') return Promise.resolve(jsonResponse({ challenges: [challenge] }));
    return Promise.resolve(jsonResponse({ initiatives: [] }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('AdminPage moderation actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOrder.mockResolvedValue({ data: [entry], error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists whispers with an explicit column list that excludes ip', async () => {
    stubFetch({});
    render(<AdminPage />);
    expect(await screen.findByText('Un whisper')).toBeInTheDocument();

    const columns = String(mockSelect.mock.calls[0][0]);
    expect(columns).toContain('mensaje');
    expect(columns).toContain('users:user_id (alias)');
    expect(columns).not.toMatch(/\bip\b|\*/);
  });

  it('does not render any IP address for a whisper', async () => {
    mockOrder.mockResolvedValue({ data: [{ ...entry, ip: '203.0.113.9' }], error: null });
    stubFetch({});
    render(<AdminPage />);
    expect(await screen.findByText('Un whisper')).toBeInTheDocument();
    expect(screen.queryByText('203.0.113.9')).not.toBeInTheDocument();
  });

  it('deletes a whisper through the admin API and removes it from the list', async () => {
    const fetchMock = stubFetch({ [`DELETE /api/admin/entries/${ENTRY_ID}`]: () => jsonResponse({ deleted: true }) });
    render(<AdminPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar' }));

    await waitFor(() => expect(screen.queryByText('Un whisper')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(`/api/admin/entries/${ENTRY_ID}`, { method: 'DELETE' });
  });

  it('shows the API error and keeps the whisper when deletion fails', async () => {
    stubFetch({ [`DELETE /api/admin/entries/${ENTRY_ID}`]: () => jsonResponse({ error: 'Solo administradores' }, false) });
    render(<AdminPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Solo administradores');
    expect(screen.getByText('Un whisper')).toBeInTheDocument();
  });

  it('shows a network error when deletion throws', async () => {
    stubFetch({ [`DELETE /api/admin/entries/${ENTRY_ID}`]: () => { throw new Error('offline'); } });
    render(<AdminPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Error de red al eliminar el whisper');
  });

  it('toggles a challenge through PATCH /api/challenges', async () => {
    const fetchMock = stubFetch({ 'PATCH /api/challenges': () => jsonResponse({ challenge: { id: CHALLENGE_ID, is_active: false } }) });
    render(<AdminPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Retos/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByRole('button', { name: 'Activar' })).toBeInTheDocument();
    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({ challengeId: CHALLENGE_ID, isActive: false });
  });

  it('surfaces challenge toggle errors instead of ignoring them', async () => {
    stubFetch({ 'PATCH /api/challenges': () => jsonResponse({ error: 'Reto no encontrado' }, false) });
    render(<AdminPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Retos/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Reto no encontrado');
    expect(screen.getByRole('button', { name: 'Desactivar' })).toBeInTheDocument();
  });

  it('shows a network error when the toggle throws', async () => {
    stubFetch({ 'PATCH /api/challenges': () => { throw new Error('offline'); } });
    render(<AdminPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Retos/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Error de red al actualizar el reto');
  });
});
