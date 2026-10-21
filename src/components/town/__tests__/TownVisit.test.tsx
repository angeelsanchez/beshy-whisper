import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toVisitorTown } from '@/lib/town';
import TownVisit from '@/components/town/TownVisit';
import { createFetchRouter } from './fetch-router';
import { makeDistrictPieces, makeTown } from './fixtures';

const OWNER = '660e8400-e29b-41d4-a716-446655440001';
let router: ReturnType<typeof createFetchRouter>;

function visitor(noteLeftToday = false, name: string | null = null) {
  return toVisitorTown({ town: makeTown('pro', {}, { name }), ownerId: OWNER, ownerName: 'Ana', noteLeftToday });
}

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('TownVisit', () => {
  it('draws a friend’s pieces without plaques to open and lists them', async () => {
    router.on(`GET /api/town/${OWNER}`, () => ({ status: 200, body: { town: visitor() } }));
    router.on(`GET /api/town/${OWNER}/pieces`, () => ({ status: 200, body: { districts: makeDistrictPieces() } }));
    const { container } = render(<TownVisit userId={OWNER} />);
    await screen.findByRole('heading', { name: 'Pueblo de Ana' });
    await waitFor(() => expect(container.querySelectorAll('svg > g[aria-hidden="true"]').length).toBeGreaterThan(25));
    expect(container.querySelector('[data-piece]')).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Lista' }));
    expect(screen.getByText('Biblioteca · 3 piezas')).toBeDefined();
  });

  it('shows a friend’s town read-only and leaves a note', async () => {
    router.on(`GET /api/town/${OWNER}`, () => ({ status: 200, body: { town: visitor() } }));
    router.on(`POST /api/town/${OWNER}/notes`, () => ({ status: 201, body: { note: { id: 'n1' } } }));
    render(<TownVisit userId={OWNER} />);
    expect(screen.getByText('Cargando el pueblo...')).toBeDefined();
    expect(await screen.findByRole('heading', { name: 'Pueblo de Ana' })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Biblioteca/ })).toBeNull();
    expect(screen.queryByText(/de foco/)).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Lista' }));
    expect(screen.getByText('Biblioteca, nivel 2: Biblioteca')).toBeDefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Dibujo' }));
    const button = screen.getByRole('button', { name: 'Dejar nota' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Déjale una nota en el buzón'), 'Qué bonita tu biblioteca');
    expect(screen.getByText('24/140 · una nota al día')).toBeDefined();
    await userEvent.click(button);
    expect(await screen.findByText('Hoy ya le has dejado una nota.')).toBeDefined();
    expect(router.bodies(`POST /api/town/${OWNER}/notes`)).toEqual([{ body: 'Qué bonita tu biblioteca' }]);
  });

  it('shows the town name with the owner and the note already left today', async () => {
    router.on(`GET /api/town/${OWNER}`, () => ({ status: 200, body: { town: visitor(true, 'Villatinta') } }));
    render(<TownVisit userId={OWNER} />);
    expect(await screen.findByRole('heading', { name: 'Villatinta' })).toBeDefined();
    expect(screen.getByText('De Ana')).toBeDefined();
    expect(screen.getByText('Hoy ya le has dejado una nota.')).toBeDefined();
  });

  it('shows note errors', async () => {
    router.on(`GET /api/town/${OWNER}`, () => ({ status: 200, body: { town: visitor() } }));
    router.on(`POST /api/town/${OWNER}/notes`, () => ({ status: 409, body: { error: 'Ya has dejado una nota hoy en este pueblo' } }));
    render(<TownVisit userId={OWNER} />);
    await userEvent.type(await screen.findByLabelText('Déjale una nota en el buzón'), 'Hola');
    await userEvent.click(screen.getByRole('button', { name: 'Dejar nota' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Ya has dejado una nota hoy en este pueblo');
  });

  it('explains when the visit is not allowed', async () => {
    router.on(`GET /api/town/${OWNER}`, () => ({ status: 403, body: { error: 'Solo puedes visitar pueblos de amigos que también te siguen' } }));
    render(<TownVisit userId={OWNER} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Solo puedes visitar pueblos de amigos');
    expect(screen.getByRole('link', { name: 'Volver a tu pueblo' }).getAttribute('href')).toBe('/pueblo');
  });

  it('handles offline', async () => {
    router.fetchMock.mockRejectedValueOnce(new Error('offline'));
    render(<TownVisit userId={OWNER} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Sin conexión');
  });
});
