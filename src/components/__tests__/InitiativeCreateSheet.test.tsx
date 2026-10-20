import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

import InitiativeCreateSheet from '../InitiativeCreateSheet';
import type { Initiative } from '@/types/initiative';

const mockFetch = vi.fn();

const existing: Initiative = {
  id: 'init-1',
  creator_id: 'u1',
  name: 'Correr',
  description: 'Salir a correr',
  icon: null,
  color: '#4A2E1B',
  category: null,
  tracking_type: 'binary',
  target_value: null,
  unit: null,
  start_date: '2026-11-01',
  end_date: null,
  max_participants: 10,
  participant_count: 1,
  is_active: true,
  reminder_time: null,
  community_streak: 0,
  created_at: '',
  updated_at: '',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

async function fillBasics(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText('Nombre'), 'Leer a diario');
  await user.type(screen.getByLabelText('Descripción'), 'Veinte minutos antes de dormir');
}

describe('InitiativeCreateSheet (create)', () => {
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the form as an accessible dialog with the 20 participants hint', () => {
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Crear iniciativa' })).toBeInTheDocument();
    expect(screen.getByLabelText('Máx. participantes')).toHaveValue(20);
    expect(screen.getByText('Hasta 20 personas')).toBeInTheDocument();
  });

  it('shows validation errors without calling the API', async () => {
    const user = userEvent.setup();
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(2);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('shows target and unit only for measured tracking types', async () => {
    const user = userEvent.setup();
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);

    expect(screen.queryByLabelText('Meta diaria')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Cantidad' }));
    expect(screen.getByLabelText('Meta diaria')).toBeInTheDocument();
    expect(screen.getByLabelText('Unidad')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Cantidad' })).toHaveAttribute('aria-checked', 'true');
  });

  it('requires a target and unit for measured initiatives', async () => {
    const user = userEvent.setup();
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);
    await user.click(screen.getByRole('radio', { name: 'Temporizador' }));

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(screen.getByText('Indica una meta y su unidad')).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('rejects more than 20 participants for Pro users', async () => {
    const user = userEvent.setup();
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);
    await user.clear(screen.getByLabelText('Máx. participantes'));
    await user.type(screen.getByLabelText('Máx. participantes'), '25');

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(screen.getByText('Elige entre 1 y 20 participantes')).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('posts the initiative and navigates to it on success', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue(jsonResponse({ initiative: { ...existing, id: 'new-id' } }, 201));
    const refresh = vi.fn();
    window.addEventListener('initiatives-changed', refresh);
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/initiatives/new-id'));
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/initiatives');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toMatchObject({
      name: 'Leer a diario',
      trackingType: 'binary',
      maxParticipants: 20,
    });
    expect(onClose).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
    window.removeEventListener('initiatives-changed', refresh);
  });

  it('shows the server error message (limit reached) with an alert', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue(jsonResponse({ error: 'Puedes tener como máximo 3 iniciativas activas.' }, 403));
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(await screen.findByText('Puedes tener como máximo 3 iniciativas activas.')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('maps server field errors onto the fields', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue(
      jsonResponse({ error: 'Invalid request data', details: { fieldErrors: { maxParticipants: ['x'] } } }, 400),
    );
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(await screen.findByText('Elige entre 1 y 20 participantes')).toBeInTheDocument();
  });

  it('falls back to a generic message when the error body is not JSON', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue(new Response('boom', { status: 500 }));
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(await screen.findByText('No se pudo guardar la iniciativa')).toBeInTheDocument();
  });

  it('shows a connection error when fetch rejects and re-enables the button', async () => {
    const user = userEvent.setup();
    mockFetch.mockRejectedValue(new Error('offline'));
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await fillBasics(user);

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(await screen.findByText('Error de conexión. Inténtalo de nuevo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear iniciativa' })).toBeEnabled();
  });

  it('does not show the participants hint to admins and allows larger groups', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue(jsonResponse({ initiative: existing }, 201));
    render(<InitiativeCreateSheet isAdmin onClose={onClose} />);
    expect(screen.queryByText('Hasta 20 personas')).not.toBeInTheDocument();
    await fillBasics(user);
    await user.clear(screen.getByLabelText('Máx. participantes'));
    await user.type(screen.getByLabelText('Máx. participantes'), '500');

    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
  });

  it('closes from the close button', async () => {
    const user = userEvent.setup();
    render(<InitiativeCreateSheet isAdmin={false} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('InitiativeCreateSheet (edit)', () => {
  const onClose = vi.fn();
  const onSaved = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prefills the editable fields and hides creation-only ones', () => {
    render(<InitiativeCreateSheet isAdmin={false} initiative={existing} onClose={onClose} onSaved={onSaved} />);
    expect(screen.getByRole('dialog', { name: 'Editar iniciativa' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Correr');
    expect(screen.getByLabelText('Máx. participantes')).toHaveValue(10);
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Inicio')).not.toBeInTheDocument();
  });

  it('patches the initiative and reports it as saved', async () => {
    const user = userEvent.setup();
    const updated = { ...existing, name: 'Correr mejor' };
    mockFetch.mockResolvedValue(jsonResponse({ initiative: updated }));
    render(<InitiativeCreateSheet isAdmin={false} initiative={existing} onClose={onClose} onSaved={onSaved} />);

    await user.clear(screen.getByLabelText('Nombre'));
    await user.type(screen.getByLabelText('Nombre'), 'Correr mejor');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/initiatives/init-1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({
      name: 'Correr mejor',
      description: 'Salir a correr',
      maxParticipants: 10,
      reminderTime: null,
    });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does not require onSaved', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue(jsonResponse({ initiative: existing }));
    render(<InitiativeCreateSheet isAdmin initiative={existing} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
  });
});
