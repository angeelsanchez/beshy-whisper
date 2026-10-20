import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { Plan } from '@/lib/pricing';
import { TWA_STORAGE_KEY } from '@/lib/twa';

const { mockUseSession } = vi.hoisted(() => ({ mockUseSession: vi.fn() }));
vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import PricingTable from '../PricingTable';
import PlanCta from '../PlanCta';
import FoundersBanner from '../FoundersBanner';
import CheckoutStatusBanner from '../CheckoutStatusBanner';
import PricingConditions from '../PricingConditions';
import PlanComparison from '../PlanComparison';

const PLUS: Plan = {
  code: 'plus',
  name: 'Plus',
  tagline: '',
  price: { monthly: 5.99, semiannual: 29.99, annual: 39.99 },
  features: [],
};

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSession.mockReturnValue({
    status: 'authenticated',
    data: { user: { id: 'u1', plan: 'plus', isFounder: false } },
    update: vi.fn(),
  });
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ enabled: true, cap: 100, claimed: 10 }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState({}, '', '/precios?checkout=success');
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('pricing components on the web', () => {
  it('render purchase UI', () => {
    const { container } = render(<PlanCta plan={PLUS} interval="annual" />);
    expect(screen.getByRole('button', { name: 'Suscribirme a Plus' })).toBeInTheDocument();
    expect(container).not.toBeEmptyDOMElement();
    render(<PricingConditions />);
    expect(screen.getByRole('heading', { name: 'Condiciones' })).toBeInTheDocument();
    render(<PlanComparison />);
    expect(screen.getByRole('heading', { name: 'Qué incluye cada plan' })).toBeInTheDocument();
  });
});

describe('pricing components inside the TWA', () => {
  beforeEach(() => sessionStorage.setItem(TWA_STORAGE_KEY, '1'));

  it('PlanCta renders nothing', () => {
    const { container } = render(<PlanCta plan={PLUS} interval="annual" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('PlanCta renders nothing while the session loads or when signed out', () => {
    mockUseSession.mockReturnValue({ status: 'loading', data: null });
    expect(render(<PlanCta plan={PLUS} interval="annual" />).container).toBeEmptyDOMElement();
    mockUseSession.mockReturnValue({ status: 'unauthenticated', data: null });
    expect(render(<PlanCta plan={PLUS} interval="annual" />).container).toBeEmptyDOMElement();
  });

  it('PricingTable renders nothing: no prices, no buttons', () => {
    const { container } = render(<PricingTable />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
  });

  it('FoundersBanner renders nothing', async () => {
    const { container } = render(<FoundersBanner />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it('CheckoutStatusBanner renders nothing even with ?checkout=success', () => {
    const { container } = render(<CheckoutStatusBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('PricingConditions renders nothing', () => {
    expect(render(<PricingConditions />).container).toBeEmptyDOMElement();
  });

  it('PlanComparison renders nothing', () => {
    expect(render(<PlanComparison />).container).toBeEmptyDOMElement();
  });
});
