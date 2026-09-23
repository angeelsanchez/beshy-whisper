import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import AdminAffiliatesPanel from '../AdminAffiliatesPanel';

const mockFetch = vi.fn();
const AFFILIATE = {
  id: 'a1', name: 'Lucía', email: null, commissionPct: 10, status: 'active', codes: ['LUCIA10'],
  activations: 3, conversions: 1, periodCommissionCents: 500, periodClawbackCents: 100,
};

function respond(body: unknown, ok = true): void {
  mockFetch.mockResolvedValueOnce({ ok, json: () => Promise.resolve(body) });
}

describe('AdminAffiliatesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('lists affiliates with the payable amount and a CSV link', async () => {
    respond({ affiliates: [AFFILIATE] });
    render(<AdminAffiliatesPanel />);
    expect(await screen.findByText('Lucía')).toBeInTheDocument();
    expect(screen.getByText(/4,00/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Descargar informe CSV/ })).toHaveAttribute('href', expect.stringContaining('/api/admin/affiliates/report?period='));
  });

  it('shows the empty state and reloads when the month changes', async () => {
    respond({ affiliates: [] });
    const { container } = render(<AdminAffiliatesPanel />);
    expect(await screen.findByText('Todavía no hay afiliados.')).toBeInTheDocument();

    respond({ affiliates: [] });
    fireEvent.change(container.querySelector('input[type="month"]') as HTMLInputElement, { target: { value: '2026-08' } });
    await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/affiliates?period=2026-08'));
  });

  it('shows load errors', async () => {
    respond({ error: 'x' }, false);
    render(<AdminAffiliatesPanel />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los afiliados');
  });

  it('requires the invoicing confirmation and creates an affiliate', async () => {
    respond({ affiliates: [] });
    render(<AdminAffiliatesPanel />);
    await screen.findByText('Todavía no hay afiliados.');

    const submit = screen.getByRole('button', { name: 'Crear afiliado' });
    expect(submit).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText('Nombre o razón social'), 'Lucía');
    await userEvent.type(screen.getByPlaceholderText('Email (opcional)'), 'l@x.es');
    await userEvent.type(screen.getByPlaceholderText(/Código/), 'lucia10');
    await userEvent.click(screen.getByRole('checkbox'));

    respond({ id: 'a1' }, true);
    respond({ affiliates: [AFFILIATE] });
    await userEvent.click(submit);

    await screen.findByText('Lucía');
    const postCall = mockFetch.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(postCall?.[1].body)).toEqual({ name: 'Lucía', code: 'lucia10', commissionPct: 10, isBusiness: true, email: 'l@x.es' });
  });

  it('surfaces creation errors from the API', async () => {
    respond({ affiliates: [] });
    render(<AdminAffiliatesPanel />);
    await screen.findByText('Todavía no hay afiliados.');

    await userEvent.type(screen.getByPlaceholderText('Nombre o razón social'), 'Lucía');
    await userEvent.type(screen.getByPlaceholderText(/Código/), 'LUCIA10');
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '12' } });
    await userEvent.click(screen.getByRole('checkbox'));

    respond({ error: 'Ese código ya existe' }, false);
    await userEvent.click(screen.getByRole('button', { name: 'Crear afiliado' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ese código ya existe');
  });
});
