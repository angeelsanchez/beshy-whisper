import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PeakEndMemory from '../PeakEndMemory';

const mockFetch = vi.fn();

function respond(body: unknown, ok = true): void {
  mockFetch.mockResolvedValueOnce({ ok, json: () => Promise.resolve(body) });
}

describe('PeakEndMemory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows one line from the past and never metrics', async () => {
    respond({ memory: { excerpt: 'Hoy respiré hondo', ago: 'hace 2 semanas' } });
    render(<PeakEndMemory isDay onClose={vi.fn()} />);
    expect(await screen.findByText('“Hoy respiré hondo”')).toBeInTheDocument();
    expect(screen.getByText(/De tu diario, hace 2 semanas/)).toBeInTheDocument();
    expect(screen.getByTestId('peak-end-memory').textContent).not.toMatch(/\d+ (likes|días seguidos)/);
  });

  it('calls onClose from the close button', async () => {
    respond({ memory: { excerpt: 'Algo', ago: 'hace 1 mes' } });
    const onClose = vi.fn();
    render(<PeakEndMemory isDay={false} onClose={onClose} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar recuerdo' }));
    expect(onClose).toHaveBeenCalled();
  });

  it.each([
    ['null memory', { memory: null }, true],
    ['malformed memory', { memory: { excerpt: 1 } }, true],
    ['non-object payload', 'x', true],
    ['http error', {}, false],
  ])('renders nothing for %s', async (_label, body, ok) => {
    respond(body, ok as boolean);
    const { container } = render(<PeakEndMemory isDay onClose={vi.fn()} />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when the request fails', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    const { container } = render(<PeakEndMemory isDay onClose={vi.fn()} />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
  });
});
