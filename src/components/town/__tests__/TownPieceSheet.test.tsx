import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TownPieceSheet from '@/components/town/TownPieceSheet';
import { createFetchRouter } from './fetch-router';
import { makePiece } from './fixtures';

let router: ReturnType<typeof createFetchRouter>;

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('TownPieceSheet', () => {
  it('shows the piece, its date and minutes, and its plaque', async () => {
    router.on('GET /api/town/plaques?kind=lectura', () => ({ status: 200, body: { plaques: [{ id: 'piece-3', note: 'Releí a Machado', minutes: 25, date: 'x' }] } }));
    const onClose = vi.fn();
    render(<TownPieceSheet piece={makePiece(3, { hasNote: true })} onClose={onClose} />);
    expect(screen.getByText('Cargando placa...')).toBeDefined();
    expect(await screen.findByText('Releí a Machado')).toBeDefined();
    expect(screen.getByText('4 de octubre · 25 min')).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('draws scaffolds and says when the plaque cannot be read', async () => {
    router.on('GET /api/town/plaques?kind=trabajo', () => ({ status: 200, body: { plaques: [] } }));
    const { unmount } = render(<TownPieceSheet piece={makePiece(2, { kind: 'trabajo', status: 'abandoned', size: 'S', minutes: undefined })} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Andamio de una caseta de herramientas pequeña' })).toBeDefined();
    expect(screen.getByText('3 de octubre')).toBeDefined();
    expect(await screen.findByText('No se ha podido leer la placa.')).toBeDefined();
    unmount();
    router.on('GET /api/town/plaques?kind=estudio', () => ({ status: 500, body: { error: 'x' } }));
    render(<TownPieceSheet piece={makePiece(1, { kind: 'estudio' })} onClose={vi.fn()} />);
    expect(await screen.findByText('No se ha podido leer la placa.')).toBeDefined();
  });
});
