import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ cookieValue: undefined as string | undefined, session: null as unknown }));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'bsy_twa' && mocks.cookieValue !== undefined ? { name, value: mocks.cookieValue } : undefined),
  }),
}));
vi.mock('next-auth', () => ({ getServerSession: async () => mocks.session }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/components/pricing/PricingTable', () => ({ default: () => <div>tabla de precios</div> }));
vi.mock('@/components/pricing/FoundersBanner', () => ({ default: () => <div>fundadores</div> }));
vi.mock('@/components/PlanStatusCard', () => ({
  default: ({ showDataExport }: { showDataExport?: boolean }) => (
    <div>tu plan actual {showDataExport === false ? 'sin exportar' : 'con exportar'}</div>
  ),
}));

import PricingPage, { metadata } from '../page';

beforeEach(() => {
  mocks.cookieValue = undefined;
  mocks.session = null;
});

describe('/precios page', () => {
  it('keeps its metadata', () => {
    expect(metadata.title).toBe('Precios');
  });

  it('renders the pricing table and founders banner on the web', async () => {
    render(await PricingPage());
    expect(screen.getByText('tabla de precios')).toBeInTheDocument();
    expect(screen.getByText('fundadores')).toBeInTheDocument();
    expect(screen.queryByText('Tu plan')).not.toBeInTheDocument();
  });

  it('ignores a bsy_twa cookie with another value', async () => {
    mocks.cookieValue = '0';
    render(await PricingPage());
    expect(screen.getByText('tabla de precios')).toBeInTheDocument();
  });

  it('renders a calm page without prices, links or buttons inside the TWA (signed out)', async () => {
    mocks.cookieValue = '1';
    const { container } = render(await PricingPage());
    expect(screen.getByRole('heading', { name: 'Tu plan' })).toBeInTheDocument();
    expect(screen.queryByText('tabla de precios')).not.toBeInTheDocument();
    expect(screen.queryByText('fundadores')).not.toBeInTheDocument();
    expect(screen.queryByText(/plan actual/)).not.toBeInTheDocument();
    expect(container.querySelector('a, button')).toBeNull();
    expect(container.textContent).not.toMatch(/https?:|€|\.es/);
  });

  it('shows only the current plan card when signed in inside the TWA', async () => {
    mocks.cookieValue = '1';
    mocks.session = { user: { id: 'u1' } };
    render(await PricingPage());
    expect(screen.getByText('tu plan actual sin exportar')).toBeInTheDocument();
    expect(screen.queryByText('tabla de precios')).not.toBeInTheDocument();
  });
});
