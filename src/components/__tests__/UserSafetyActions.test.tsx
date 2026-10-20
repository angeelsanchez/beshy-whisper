import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockMarkBlocked, mockMarkUnblocked, blockedState } = vi.hoisted(() => ({
  mockMarkBlocked: vi.fn(),
  mockMarkUnblocked: vi.fn(),
  blockedState: { ids: new Set<string>() },
}));

vi.mock('@/hooks/useBlockedUsers', () => ({
  useBlockedUsers: () => ({
    blocked: blockedState.ids,
    markBlocked: mockMarkBlocked,
    markUnblocked: mockMarkUnblocked,
  }),
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import UserSafetyActions from '@/components/UserSafetyActions';

const TARGET = '22222222-2222-4222-8222-222222222222';
const ENTRY = '44444444-4444-4444-4444-444444444444';
const mockFetch = vi.fn();

function respond(ok: boolean, body: unknown = {}): void {
  mockFetch.mockResolvedValueOnce({ ok, status: ok ? 200 : 400, json: () => Promise.resolve(body) });
}

async function openMenu(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Más opciones' }));
  return user;
}

describe('UserSafetyActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    blockedState.ids = new Set();
    vi.stubGlobal('fetch', mockFetch);
  });

  it('starts closed and opens a quiet menu with report and block', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    expect(screen.queryByRole('menu')).toBeNull();
    await openMenu();
    expect(screen.getByRole('menuitem', { name: /Denunciar/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Bloquear a Ana/ })).toBeTruthy();
  });

  it('sends a report with reason, entry and details', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" entryId={ENTRY} />);
    const user = await openMenu();
    await user.click(screen.getByRole('menuitem', { name: /Denunciar/ }));
    expect(screen.getByRole('dialog', { name: 'Denunciar whisper' })).toBeTruthy();

    const submit = screen.getByRole('button', { name: 'Enviar denuncia' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByLabelText('Acoso'));
    await user.type(screen.getByLabelText('Detalles (opcional)'), '  insultos ');
    respond(true, { id: 'r1' });
    await user.click(submit);

    expect(await screen.findByText('Gracias. Revisaremos tu denuncia.')).toBeTruthy();
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('/api/reports');
    expect(JSON.parse(init.body)).toEqual({ targetUserId: TARGET, entryId: ENTRY, reason: 'acoso', details: 'insultos' });

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the server error when a report is rejected (e.g. rate limit)', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    await user.click(screen.getByRole('menuitem', { name: /Denunciar/ }));
    expect(screen.getByRole('dialog', { name: 'Denunciar a Ana' })).toBeTruthy();
    await user.click(screen.getByLabelText('Spam'));
    respond(false, { error: 'Has enviado demasiadas denuncias hoy. Inténtalo mañana.' });
    await user.click(screen.getByRole('button', { name: 'Enviar denuncia' }));
    expect((await screen.findByRole('alert')).textContent).toContain('demasiadas denuncias');
  });

  it('falls back to a generic error on network failure or non-JSON error', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    await user.click(screen.getByRole('menuitem', { name: /Denunciar/ }));
    await user.click(screen.getByLabelText('Otro'));
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await user.click(screen.getByRole('button', { name: 'Enviar denuncia' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo enviar la denuncia');

    mockFetch.mockResolvedValueOnce({ ok: false, status: 500, json: () => Promise.reject(new Error('no json')) });
    await user.click(screen.getByRole('button', { name: 'Enviar denuncia' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('alert').textContent).toContain('No se pudo enviar la denuncia');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('confirms before blocking and marks the user as blocked', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    await user.click(screen.getByRole('menuitem', { name: /Bloquear a Ana/ }));
    expect(screen.getByRole('alertdialog', { name: '¿Bloquear a Ana?' })).toBeTruthy();
    expect(mockFetch).not.toHaveBeenCalled();

    respond(true, { blocked: true });
    await user.click(screen.getByRole('button', { name: 'Bloquear' }));
    await waitFor(() => expect(mockMarkBlocked).toHaveBeenCalledWith(TARGET));
    expect(mockFetch.mock.calls[0][0]).toBe('/api/blocks');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('shows an error when blocking fails', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    await user.click(screen.getByRole('menuitem', { name: /Bloquear a Ana/ }));
    respond(false, { error: 'No encontrado' });
    await user.click(screen.getByRole('button', { name: 'Bloquear' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No encontrado');

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await user.click(screen.getByRole('button', { name: 'Bloquear' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No se pudo bloquear'));
    expect(mockMarkBlocked).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('offers unblock for an already blocked user', async () => {
    blockedState.ids = new Set([TARGET]);
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    expect(screen.queryByRole('menuitem', { name: /Bloquear/ })).toBeNull();
    respond(true, { blocked: false });
    await user.click(screen.getByRole('menuitem', { name: /Desbloquear/ }));
    await waitFor(() => expect(mockMarkUnblocked).toHaveBeenCalledWith(TARGET));
    expect(mockFetch.mock.calls[0]).toEqual([`/api/blocks/${TARGET}`, { method: 'DELETE' }]);
  });

  it('does not mark unblocked when the request fails', async () => {
    blockedState.ids = new Set([TARGET]);
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    respond(false);
    await user.click(screen.getByRole('menuitem', { name: /Desbloquear/ }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

    await openMenu();
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await user.click(screen.getByRole('menuitem', { name: /Desbloquear/ }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(mockMarkUnblocked).not.toHaveBeenCalled();
  });

  it('toggles the menu closed with the same button', async () => {
    render(<UserSafetyActions targetUserId={TARGET} targetName="Ana" />);
    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Más opciones' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
