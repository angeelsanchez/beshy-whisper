import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockUseReferralDashboard = vi.fn();
vi.mock('@/hooks/useReferralDashboard', () => ({ useReferralDashboard: () => mockUseReferralDashboard() }));

import ReferralDashboard from '../ReferralDashboard';

const DATA = {
  inviteCode: 'AMIGO-ABC123',
  inviteUrl: 'https://whisper/?ref=AMIGO-ABC123',
  invitedActivated: 2,
  rewardsThisYear: 2,
  rewardsCap: 6,
  rewardActiveUntil: '2026-11-01T00:00:00Z',
  affiliate: null,
};

function setup(overrides: Record<string, unknown> = {}) {
  const createInviteLink = vi.fn().mockResolvedValue(undefined);
  mockUseReferralDashboard.mockReturnValue({ data: DATA, loading: false, creating: false, error: null, createInviteLink, ...overrides });
  return createInviteLink;
}

describe('ReferralDashboard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows a loader while loading', () => {
    setup({ loading: true, data: null });
    render(<ReferralDashboard isDay />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('shows the invite link, stats and active reward', () => {
    setup();
    render(<ReferralDashboard isDay />);
    expect(screen.getByText(DATA.inviteUrl)).toBeInTheDocument();
    expect(screen.getByText('2/6')).toBeInTheDocument();
    expect(screen.getByText(/Tienes Plus por invitaciones hasta/)).toBeInTheDocument();
  });

  it('copies the link to the clipboard', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ReferralDashboard isDay={false} />);
    await userEvent.click(screen.getByRole('button', { name: /Copiar/ }));
    expect(writeText).toHaveBeenCalledWith(DATA.inviteUrl);
    expect(screen.getByRole('button', { name: /Copiado/ })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByRole('button', { name: /Copiar/ })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('offers to create a link when there is none', async () => {
    const create = setup({ data: { ...DATA, inviteCode: null, inviteUrl: null, rewardActiveUntil: null } });
    render(<ReferralDashboard isDay />);
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi enlace' }));
    expect(create).toHaveBeenCalled();
  });

  it('shows creating state and errors', () => {
    setup({ data: { ...DATA, inviteUrl: null }, creating: true, error: 'No se pudo crear tu enlace' });
    render(<ReferralDashboard isDay />);
    expect(screen.getByRole('button', { name: 'Creando…' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo crear tu enlace');
  });

  it('renders the affiliate panel with payable commissions', () => {
    setup({
      data: {
        ...DATA,
        affiliate: {
          name: 'Lucía', commissionPct: 10, codes: ['LUCIA10'], clicks: 30, activations: 4, conversions: 2,
          commissions: [{ period: '2026-09', commissionCents: 800, clawbackCents: 100 }],
        },
      },
    });
    render(<ReferralDashboard isDay />);
    expect(screen.getByText('Panel de afiliado')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText(/7,00/)).toBeInTheDocument();
  });

  it('renders an empty affiliate panel', () => {
    setup({
      data: { ...DATA, affiliate: { name: 'L', commissionPct: 10, codes: [], clicks: 0, activations: 0, conversions: 0, commissions: [] } },
    });
    render(<ReferralDashboard isDay={false} />);
    expect(screen.getByText('Aún no hay comisiones.')).toBeInTheDocument();
  });
});
