import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const { mockLoggerWarn } = vi.hoisted(() => ({ mockLoggerWarn: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: mockLoggerWarn, info: vi.fn() } }));

import FoundersBanner from '../FoundersBanner';

const mockFetch = vi.fn();

function respond(body: unknown, ok = true): void {
  mockFetch.mockResolvedValue({ ok, json: () => Promise.resolve(body) });
}

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.fetch = mockFetch as unknown as typeof fetch;
});

describe('FoundersBanner', () => {
  it('shows remaining seats from the public endpoint', async () => {
    respond({ cap: 25, claimed: 7, enabled: true });
    render(<FoundersBanner />);
    expect(await screen.findByText('18 de 25')).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledWith('/api/billing/founders');
  });

  it('uses gender-neutral wording and warns that paying first gives up the slot', async () => {
    respond({ cap: 25, claimed: 7, enabled: true });
    render(<FoundersBanner />);
    expect(await screen.findByText(/Plazas de miembro fundador: quedan/)).toBeInTheDocument();
    expect(screen.getByText(/Si pagas un plan antes de publicarlo, ya no podrás optar a una plaza/)).toBeInTheDocument();
    expect(screen.queryByText(/Fundadores:/)).not.toBeInTheDocument();
  });

  it('renders nothing while loading', () => {
    mockFetch.mockReturnValue(new Promise(() => undefined));
    const { container } = render(<FoundersBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('hides itself when the offer is disabled', async () => {
    respond({ cap: 25, claimed: 0, enabled: false });
    const { container } = render(<FoundersBanner />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('hides itself when no seats remain', async () => {
    respond({ cap: 25, claimed: 25, enabled: true });
    const { container } = render(<FoundersBanner />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('hides itself on a non-OK response', async () => {
    respond({ error: 'No disponible' }, false);
    const { container } = render(<FoundersBanner />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('hides itself on a malformed payload', async () => {
    respond({ cap: 'many', claimed: 1, enabled: true });
    const { container } = render(<FoundersBanner />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('hides itself and logs a warning on network error', async () => {
    mockFetch.mockRejectedValue(new Error('offline'));
    const { container } = render(<FoundersBanner />);
    await waitFor(() => expect(mockLoggerWarn).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
