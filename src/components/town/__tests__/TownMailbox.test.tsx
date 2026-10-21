import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TownMailbox from '@/components/town/TownMailbox';
import { createFetchRouter } from './fetch-router';

let router: ReturnType<typeof createFetchRouter>;
const note = { id: 'n1', body: 'Hola', date: '2026-10-21', createdAt: 'x', author: { id: 'a', name: 'Ana' } };

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('TownMailbox', () => {
  it('shows load errors', async () => {
    router.on('GET /api/town/notes', () => ({ status: 500, body: { error: 'Error interno' } }));
    render(<TownMailbox onClose={vi.fn()} />);
    expect(screen.getByText('Cargando...')).toBeDefined();
    expect((await screen.findByRole('alert')).textContent).toBe('Error interno');
  });

  it('keeps the note when deleting fails and lets you cancel', async () => {
    router.on('GET /api/town/notes', () => ({ status: 200, body: { notes: [note] } }));
    router.on('DELETE /api/town/notes/n1', () => ({ status: 403, body: { error: 'No tienes permiso' } }));
    render(<TownMailbox onClose={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar nota de Ana' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar nota de Ana' }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('No tienes permiso');
    expect(screen.getByText('Hola')).toBeDefined();
  });

  it('signs each note with the author’s display name, not the BSY code', async () => {
    router.on('GET /api/town/notes', () => ({ status: 200, body: { notes: [note] } }));
    render(<TownMailbox onClose={vi.fn()} />);
    expect(await screen.findByText('Ana · 21 de octubre')).toBeDefined();
    expect(screen.queryByText(/BSY/)).toBeNull();
  });

  it('ignores a late response after closing', async () => {
    type FetchResult = Awaited<ReturnType<typeof router.fetchMock>>;
    let resolve: (v: FetchResult) => void = () => undefined;
    router.fetchMock.mockReturnValueOnce(new Promise<FetchResult>((r) => { resolve = r; }));
    const { unmount } = render(<TownMailbox onClose={vi.fn()} />);
    unmount();
    resolve({ ok: true, status: 200, json: () => Promise.resolve({ notes: [note] }) });
    await Promise.resolve();
    expect(screen.queryByText('Hola')).toBeNull();
  });
});
