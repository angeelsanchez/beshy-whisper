import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import AdminSupportPanel from '@/components/AdminSupportPanel';

const mockFetch = vi.fn();

const message = {
  id: 'm1',
  category: 'withdrawal',
  message: 'Quiero desistir de Pro',
  status: 'open',
  email: 'ana@example.com',
  createdAt: '2026-10-21T10:00:00Z',
  answeredAt: null,
  user: { id: 'u1', alias: 'ana' },
};

function respond(ok: boolean, body: unknown): void {
  mockFetch.mockResolvedValueOnce({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
}

describe('AdminSupportPanel', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
  });

  it('lists open messages with category, sender, reply link and text', async () => {
    respond(true, { messages: [message, { ...message, id: 'm2', user: null, email: null, message: 'Mensaje anónimo' }, { ...message, id: 'm3', user: { id: 'u3', alias: null }, message: 'Sin alias' }] });
    render(<AdminSupportPanel />);
    expect(await screen.findByText('Quiero desistir de Pro')).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledWith('/api/admin/support?status=open');
    expect(screen.getAllByText('Desistimiento (14 días)')).toHaveLength(3);
    expect(screen.getByText(/@ana/)).toBeInTheDocument();
    expect(screen.getByText(/Invitado/)).toBeInTheDocument();
    expect(screen.getByText(/Cuenta sin alias/)).toBeInTheDocument();
    expect(screen.getByText(/sin email/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'ana@example.com' })[0].getAttribute('href')).toMatch(/^mailto:ana@example\.com\?subject=/);
  });

  it('marks a message answered and removes it from the open list', async () => {
    respond(true, { messages: [message] });
    render(<AdminSupportPanel />);
    const user = userEvent.setup();
    await screen.findByText('Quiero desistir de Pro');
    respond(true, { ok: true });
    await user.click(screen.getByRole('button', { name: 'Marcar respondido' }));
    await waitFor(() => expect(screen.queryByText('Quiero desistir de Pro')).toBeNull());
    expect(mockFetch.mock.calls[1][0]).toBe('/api/admin/support');
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toEqual({ id: 'm1', status: 'answered' });
  });

  it('switches filters; answered can only be closed, closed has no actions', async () => {
    respond(true, { messages: [] });
    render(<AdminSupportPanel />);
    const user = userEvent.setup();
    expect(await screen.findByText('No hay mensajes.')).toBeInTheDocument();

    respond(true, { messages: [{ ...message, status: 'answered' }] });
    await user.click(screen.getByRole('button', { name: 'Respondidos' }));
    await screen.findByText('Quiero desistir de Pro');
    expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/support?status=answered');
    expect(screen.queryByRole('button', { name: 'Marcar respondido' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();

    respond(true, { messages: [{ ...message, status: 'closed' }] });
    await user.click(screen.getByRole('button', { name: 'Cerrados' }));
    await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/support?status=closed'));
    await screen.findByText('Quiero desistir de Pro');
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
  });

  it('shows load and update errors', async () => {
    respond(false, { error: 'Solo administradores' });
    const { unmount } = render(<AdminSupportPanel />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los mensajes');
    unmount();

    respond(false, {});
    render(<AdminSupportPanel />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los mensajes');
  });

  it('keeps the message when the update fails', async () => {
    respond(true, { messages: [message] });
    render(<AdminSupportPanel />);
    const user = userEvent.setup();
    await screen.findByText('Quiero desistir de Pro');
    respond(false, {});
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar el mensaje');
    expect(screen.getByText('Quiero desistir de Pro')).toBeInTheDocument();
  });

  it('treats a missing messages field as empty', async () => {
    respond(true, {});
    render(<AdminSupportPanel />);
    expect(await screen.findByText('No hay mensajes.')).toBeInTheDocument();
  });
});
