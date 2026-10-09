import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ManifestationCard from '../ManifestationCard';
import ManifestationSection from '../ManifestationSection';
import ManifestationCelebrationModal from '../ManifestationCelebrationModal';
import type { FulfilledManifestation, Manifestation } from '@/hooks/useManifestations';

const mockFetch = vi.fn();

function makeManifestation(overrides: Partial<Manifestation> = {}): Manifestation {
  return {
    id: 'm1',
    content: 'Tengo paz',
    status: 'active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    fulfilledAt: null,
    daysManifesting: 12,
    reaffirmationCount: 4,
    reaffirmedToday: false,
    ...overrides,
  };
}

const fulfilled: FulfilledManifestation = {
  id: 'm1',
  content: 'Tengo paz',
  status: 'fulfilled',
  createdAt: '2026-01-01',
  fulfilledAt: '2026-02-01',
  daysManifesting: 31,
  reaffirmationCount: 20,
};

describe('ManifestationCard', () => {
  it('shows content, days as text and toggles selection', async () => {
    const onToggle = vi.fn();
    render(
      <ManifestationCard
        manifestation={makeManifestation()}
        isSelected={false}
        onToggle={onToggle}
        onFulfill={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText('Tengo paz')).toBeInTheDocument();
    expect(screen.getByText('12 días')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Seleccionar manifestación' }));
    expect(onToggle).toHaveBeenCalled();
  });

  it('marks selection with a check and reaffirmed-today with text', () => {
    render(
      <ManifestationCard
        manifestation={makeManifestation({ reaffirmedToday: true })}
        isSelected
        onToggle={vi.fn()}
        onFulfill={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Deseleccionar manifestación' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Hoy')).toBeInTheDocument();
  });

  it('offers fulfil and delete from the menu and closes on outside click', async () => {
    const onFulfill = vi.fn();
    const onDelete = vi.fn();
    render(
      <ManifestationCard
        manifestation={makeManifestation()}
        isSelected={false}
        onToggle={vi.fn()}
        onFulfill={onFulfill}
        onDelete={onDelete}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    await userEvent.click(screen.getByRole('button', { name: 'Se cumplió' }));
    expect(onFulfill).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(onDelete).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeInTheDocument();
    await userEvent.click(document.body);
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull();
  });
});

describe('ManifestationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function respondList(manifestations: Manifestation[]): void {
    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ manifestations }) });
  }

  it('preselects the ones not reaffirmed today and reports them', async () => {
    respondList([makeManifestation(), makeManifestation({ id: 'm2', content: 'Otra', reaffirmedToday: true })]);
    const onSelectionChange = vi.fn();
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={onSelectionChange} />);
    expect(await screen.findByRole('button', { name: /mis manifestaciones/i })).toHaveTextContent('1 para reafirmar');
    await waitFor(() => expect(onSelectionChange).toHaveBeenLastCalledWith(['m1']));
  });

  it('expands to list manifestations and toggles selection', async () => {
    respondList([makeManifestation()]);
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={vi.fn()} />);
    const header = await screen.findByRole('button', { name: /mis manifestaciones/i });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Deseleccionar manifestación' }));
    expect(screen.getByRole('button', { name: 'Seleccionar manifestación' })).toBeInTheDocument();
  });

  it('shows an empty state and creates a manifestation', async () => {
    respondList([]);
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /mis manifestaciones/i }));
    expect(screen.getByText('Aún no tienes manifestaciones activas')).toBeInTheDocument();

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ manifestation: makeManifestation({ id: 'new', content: 'Nueva' }) }),
    });
    await userEvent.click(screen.getByRole('button', { name: /agregar manifestación/i }));
    await userEvent.type(screen.getByPlaceholderText(/escribe lo que quieres manifestar/i), 'Nueva');
    expect(screen.getByText('5/200 caracteres')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Crear manifestación' }));
    expect(await screen.findByText('Nueva')).toBeInTheDocument();
  });

  it('cancels the create form', async () => {
    respondList([]);
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /mis manifestaciones/i }));
    await userEvent.click(screen.getByRole('button', { name: /agregar manifestación/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByPlaceholderText(/escribe lo que quieres manifestar/i)).toBeNull();
  });

  it('reports a fulfilled manifestation and removes it', async () => {
    respondList([makeManifestation()]);
    const onFulfilled = vi.fn();
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={vi.fn()} onFulfilled={onFulfilled} />);
    await userEvent.click(await screen.findByRole('button', { name: /mis manifestaciones/i }));
    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ manifestation: fulfilled }) });
    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    await userEvent.click(screen.getByRole('button', { name: 'Se cumplió' }));
    await waitFor(() => expect(onFulfilled).toHaveBeenCalledWith(fulfilled));
    expect(screen.queryByText('Tengo paz')).toBeNull();
  });

  it('deletes a manifestation', async () => {
    respondList([makeManifestation()]);
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /mis manifestaciones/i }));
    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) });
    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(screen.queryByText('Tengo paz')).toBeNull());
    expect(mockFetch).toHaveBeenLastCalledWith('/api/manifestations/m1', { method: 'DELETE' });
  });

  it('does not fetch when there is no user', async () => {
    const { container } = render(<ManifestationSection isDay userId="" onSelectionChange={vi.fn()} />);
    await waitFor(() => expect(container.firstChild).not.toBeNull());
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('survives failing requests', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    render(<ManifestationSection isDay={false} userId="u1" onSelectionChange={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /mis manifestaciones/i })).toBeInTheDocument();
  });
});

describe('ManifestationCelebrationModal', () => {
  it('renders nothing when closed or without manifestation', () => {
    const { container, rerender } = render(
      <ManifestationCelebrationModal isOpen={false} onClose={vi.fn()} manifestation={fulfilled} onShare={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
    rerender(<ManifestationCelebrationModal isOpen onClose={vi.fn()} manifestation={null} onShare={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('is a plain sheet: calm heading, text stats, no animation or confetti', () => {
    render(<ManifestationCelebrationModal isOpen onClose={vi.fn()} manifestation={fulfilled} onShare={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Manifestación cumplida.' })).toBeInTheDocument();
    expect(screen.getByText(/31 días manifestando · 20 reafirmaciones/)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toMatch(/confetti|celebration-pop|pulse-glow|animate-/);
  });

  it('shares or closes', async () => {
    const onShare = vi.fn();
    const onClose = vi.fn();
    render(<ManifestationCelebrationModal isOpen onClose={onClose} manifestation={fulfilled} onShare={onShare} />);
    await userEvent.click(screen.getByRole('button', { name: 'Compartir mi logro' }));
    expect(onShare).toHaveBeenCalledWith(fulfilled);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar en privado' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('locks body scroll only while open', () => {
    const { rerender } = render(
      <ManifestationCelebrationModal isOpen onClose={vi.fn()} manifestation={fulfilled} onShare={vi.fn()} />,
    );
    expect(document.body.style.overflow).toBe('hidden');
    rerender(<ManifestationCelebrationModal isOpen={false} onClose={vi.fn()} manifestation={fulfilled} onShare={vi.fn()} />);
    expect(document.body.style.overflow).toBe('');
  });
});
