import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null, update: vi.fn() }),
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import PricingTable from '../PricingTable';

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/precios');
});

describe('PricingTable', () => {
  it('shows the annual total as the main figure with the monthly equivalent below', () => {
    render(<PricingTable />);
    expect(screen.getByText('39,99€')).toBeInTheDocument();
    expect(screen.getByText(/Equivale a 3,33€\/mes, en un único pago/)).toBeInTheDocument();
  });

  it('switches to monthly prices', () => {
    render(<PricingTable />);
    fireEvent.click(screen.getByRole('button', { name: 'Mensual' }));
    expect(screen.getByText('5,99€')).toBeInTheDocument();
    expect(screen.queryByText(/Equivale a/)).not.toBeInTheDocument();
  });

  it('reads the interval from the URL', () => {
    window.history.replaceState(null, '', '/precios?interval=semiannual');
    render(<PricingTable />);
    expect(screen.getByText('29,99€')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '6 meses' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('states the annual Plus→Pro difference computed from the prices', () => {
    render(<PricingTable />);
    expect(screen.getByText('Por 10 € más al año, Pro lo tiene todo.')).toBeInTheDocument();
    expect(screen.getByText('49,99€')).toBeInTheDocument();
  });

  it('renders card headlines derived from the matrix and the tier lead-ins', () => {
    render(<PricingTable />);
    expect(screen.getAllByText('Hábitos: 3 activos').length).toBeGreaterThan(0);
    expect(screen.getByText('Todo lo de Base, y además:')).toBeInTheDocument();
    expect(screen.getByText('Todo lo de Plus, y además:')).toBeInTheDocument();
  });

  it('renders the comparison table with group headings and value states', () => {
    render(<PricingTable />);
    const table = screen.getByRole('table');
    for (const group of ['Escribir', 'Foco', 'Hábitos', 'Comunidad', 'Exportar']) {
      expect(within(table).getByRole('columnheader', { name: group })).toBeInTheDocument();
    }
    const pdfRow = within(table).getByRole('row', { name: /Exportar en PDF/ });
    expect(within(pdfRow).getByText('No incluido')).toBeInTheDocument();
    expect(within(pdfRow).getAllByText('Incluido')).toHaveLength(2);
    const habitsRow = within(table).getByRole('row', { name: /^Hábitos 3 activos/ });
    expect(within(habitsRow).getByText('3 activos')).toBeInTheDocument();
    expect(within(habitsRow).getByText('10 activos')).toBeInTheDocument();
    expect(within(habitsRow).getByText('ilimitados')).toBeInTheDocument();
  });

  it('renders the stacked mobile comparison per group', () => {
    render(<PricingTable />);
    const group = screen.getByRole('region', { name: 'Exportar' });
    expect(within(group).getByText('Exportar sin marca de agua')).toBeInTheDocument();
    expect(within(group).getAllByText('Base').length).toBeGreaterThan(0);
  });

  it('renders the conditions and links to the contractual terms', () => {
    render(<PricingTable />);
    const conditions = screen.getByRole('region', { name: 'Condiciones' });
    expect(within(conditions).getByText(/14 días de Pro sin tarjeta/)).toBeInTheDocument();
    expect(within(conditions).getByText(/incluyen IVA/)).toBeInTheDocument();
    expect(within(conditions).getByText(/Pro: 7,99 €\/mes, 34,99 € cada 6 meses o 49,99 €\/año/)).toBeInTheDocument();
    expect(within(conditions).getByText(/mantienes tus condiciones/)).toBeInTheDocument();
    expect(within(conditions).getByText(/15 días antes/)).toBeInTheDocument();
    expect(within(conditions).getByText(/No se borra nada/)).toBeInTheDocument();
    expect(within(conditions).getByRole('link', { name: 'Términos y condiciones' })).toHaveAttribute(
      'href',
      '/legal/terminos',
    );
  });
});
