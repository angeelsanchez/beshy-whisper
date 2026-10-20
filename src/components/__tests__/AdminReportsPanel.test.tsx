import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import AdminReportsPanel from '@/components/AdminReportsPanel';

const mockFetch = vi.fn();

const report = {
  id: 'r1',
  reason: 'acoso',
  details: 'Me insulta',
  status: 'open',
  createdAt: '2026-10-20T10:00:00Z',
  reporter: { id: 'u1', alias: 'rep' },
  target: { id: 'u2', alias: 'ana', name: 'Ana' },
  entry: { id: 'e1', mensaje: 'texto ofensivo', hiddenAt: null },
};

function respond(ok: boolean, body: unknown): void {
  mockFetch.mockResolvedValueOnce({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
}

describe('AdminReportsPanel', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
  });

  it('lists open reports with reason, target, details and whisper', async () => {
    respond(true, { reports: [report] });
    render(<AdminReportsPanel />);
    expect(await screen.findByText('texto ofensivo')).toBeTruthy();
    expect(screen.getByText('Acoso')).toBeTruthy();
    expect(screen.getByText('Me insulta')).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledWith('/api/admin/reports?status=open');
  });

  it('marks a report reviewed and removes it from the list', async () => {
    respond(true, { reports: [report] });
    render(<AdminReportsPanel />);
    const user = userEvent.setup();
    await screen.findByText('texto ofensivo');
    respond(true, { ok: true });
    await user.click(screen.getByRole('button', { name: 'Marcar revisada' }));
    await waitFor(() => expect(screen.queryByText('texto ofensivo')).toBeNull());
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toEqual({ reportId: 'r1', status: 'reviewed', hideEntry: false });
  });

  it('hides the whisper (actioned)', async () => {
    respond(true, { reports: [report] });
    render(<AdminReportsPanel />);
    const user = userEvent.setup();
    await screen.findByText('texto ofensivo');
    respond(true, { ok: true });
    await user.click(screen.getByRole('button', { name: 'Ocultar whisper' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toEqual({ reportId: 'r1', status: 'actioned', hideEntry: true });
  });

  it('shows an error when an action fails', async () => {
    respond(true, { reports: [report] });
    render(<AdminReportsPanel />);
    const user = userEvent.setup();
    await screen.findByText('texto ofensivo');
    respond(false, {});
    await user.click(screen.getByRole('button', { name: 'Marcar revisada' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo actualizar');
    expect(screen.getByText('texto ofensivo')).toBeTruthy();
  });

  it('switches filters, shows the empty state and hides actions for closed reports', async () => {
    respond(true, { reports: [] });
    render(<AdminReportsPanel />);
    expect(await screen.findByText('No hay denuncias.')).toBeTruthy();

    respond(true, {
      reports: [{ ...report, status: 'actioned', details: null, reporter: { id: 'u1', alias: null }, target: { id: 'u2', alias: null, name: null }, entry: { ...report.entry, hiddenAt: '2026-10-20T11:00:00Z' } }],
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Con acción' }));
    expect(await screen.findByText('Oculto')).toBeTruthy();
    expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/reports?status=actioned');
    expect(screen.queryByRole('button', { name: 'Marcar revisada' })).toBeNull();
  });

  it('shows a load error', async () => {
    respond(false, { error: 'x' });
    render(<AdminReportsPanel />);
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudieron cargar');
  });

  it('handles a body without reports and without error message', async () => {
    respond(true, {});
    const { unmount } = render(<AdminReportsPanel />);
    expect(await screen.findByText('No hay denuncias.')).toBeTruthy();
    unmount();
    respond(false, {});
    render(<AdminReportsPanel />);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
