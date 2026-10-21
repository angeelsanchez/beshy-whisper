import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null, update: vi.fn() }),
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import PricingTable from '../PricingTable';

/** getByRole over the whole pricing DOM is slow when other suites run in parallel. */
const SLOW_ROLE_QUERY_TIMEOUT_MS = 20_000;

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
    expect(screen.getByText('Por 5 € más al año, Pro lo tiene todo.')).toBeInTheDocument();
    expect(screen.getByText('44,99€')).toBeInTheDocument();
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
  }, SLOW_ROLE_QUERY_TIMEOUT_MS);

  it('words the Plus→Pro difference for the selected interval', () => {
    render(<PricingTable />);
    fireEvent.click(screen.getByRole('button', { name: 'Mensual' }));
    expect(screen.getByText('Por 1 € más al mes, Pro lo tiene todo.')).toBeInTheDocument();
    expect(screen.queryByText(/más al año/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '6 meses' }));
    expect(screen.getByText('Por 3 € más cada 6 meses, Pro lo tiene todo.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Anual' }));
    expect(screen.getByText('Por 5 € más al año, Pro lo tiene todo.')).toBeInTheDocument();
  });

  it('starts the mobile comparison collapsed into its groups', () => {
    render(<PricingTable />);
    for (const group of ['Escribir', 'Foco', 'Hábitos', 'Comunidad', 'Exportar']) {
      const region = screen.getByRole('region', { name: group });
      const toggle = within(region).getByRole('button', { name: new RegExp(`^${group}`) });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).not.toBeVisible();
    }
    expect(within(screen.getByRole('region', { name: 'Exportar' })).getByText('Exportar sin marca de agua')).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Ver comparación completa' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens one mobile group at a time, showing the plan names once per group', () => {
    render(<PricingTable />);
    const region = screen.getByRole('region', { name: 'Exportar' });
    const toggle = within(region).getByRole('button', { name: /^Exportar/ });
    expect(toggle).toHaveTextContent('4 funciones');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const row = within(region).getByText('Exportar sin marca de agua').closest('li');
    expect(row).toBeVisible();
    expect(row).toHaveTextContent(/Base:\s*—No incluido/);
    expect(row).toHaveTextContent(/Plus:\s*Incluido/);
    expect(within(screen.getByRole('region', { name: 'Escribir' })).getByText('Objetivos diarios')).not.toBeVisible();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(row).not.toBeVisible();
  });

  it('"Ver comparación completa" expands and collapses every mobile group', () => {
    render(<PricingTable />);
    fireEvent.click(within(screen.getByRole('region', { name: 'Foco' })).getByRole('button', { name: /^Foco/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver comparación completa' }));
    for (const group of ['Escribir', 'Foco', 'Hábitos', 'Comunidad', 'Exportar']) {
      const region = screen.getByRole('region', { name: group });
      expect(within(region).getByRole('button', { name: new RegExp(`^${group}`) })).toHaveAttribute('aria-expanded', 'true');
    }
    const goals = within(screen.getByRole('region', { name: 'Escribir' })).getByText('Objetivos diarios');
    expect(goals).toBeVisible();

    const collapse = screen.getByRole('button', { name: 'Ocultar comparación completa' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapse);
    expect(goals).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Ver comparación completa' })).toBeInTheDocument();
  });

  it('renders the conditions and links to the contractual terms', () => {
    render(<PricingTable />);
    const conditions = screen.getByRole('region', { name: 'Condiciones' });
    expect(within(conditions).getByText(/14 días de Pro sin tarjeta/)).toBeInTheDocument();
    expect(within(conditions).getByText(/incluyen IVA/)).toBeInTheDocument();
    expect(within(conditions).getByText(/Pro: 6,99 €\/mes, 32,99 € cada 6 meses o 44,99 €\/año/)).toBeInTheDocument();
    expect(within(conditions).getByText(/mantienes tus condiciones/)).toBeInTheDocument();
    expect(within(conditions).getByText(/15 días antes/)).toBeInTheDocument();
    expect(within(conditions).getByText(/No se borra nada/)).toBeInTheDocument();
    expect(within(conditions).getByRole('link', { name: 'Términos y condiciones' })).toHaveAttribute(
      'href',
      '/legal/terminos',
    );
  });
});
