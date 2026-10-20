import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockUseAuthSession, mockUseInitiatives } = vi.hoisted(() => ({
  mockUseAuthSession: vi.fn(),
  mockUseInitiatives: vi.fn(),
}));

vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mockUseAuthSession }));
vi.mock('@/hooks/useInitiatives', () => ({ useInitiatives: mockUseInitiatives }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

import CommunityTab from '../CommunityTab';

function sessionWith(user: Record<string, unknown>): void {
  mockUseAuthSession.mockReturnValue({ session: { user: { id: 'u1', ...user } } });
}

describe('CommunityTab create button', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseInitiatives.mockReturnValue({
      joinedInitiatives: [],
      availableInitiatives: [],
      loading: false,
      join: vi.fn(),
    });
  });

  it('shows the empty state together with the create button', () => {
    sessionWith({ plan: 'pro', isFounder: false, role: 'user' });
    render(<CommunityTab />);
    expect(screen.getByText('No hay iniciativas comunitarias por ahora.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear iniciativa' })).toBeInTheDocument();
  });

  it('hides the button while loading', () => {
    sessionWith({ plan: 'pro' });
    mockUseInitiatives.mockReturnValue({ joinedInitiatives: [], availableInitiatives: [], loading: true, join: vi.fn() });
    render(<CommunityTab />);
    expect(screen.queryByRole('button', { name: /Crear iniciativa/ })).not.toBeInTheDocument();
  });

  it.each([
    ['free', 'Base'],
    ['plus', 'Plus'],
  ])('marks the button with Pro and opens the explainer sheet for %s users (%s)', async (plan) => {
    const user = userEvent.setup();
    sessionWith({ plan, isFounder: false, role: 'user' });
    render(<CommunityTab />);

    expect(screen.getByText('Pro')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Crear iniciativa/ }));

    expect(screen.getByRole('dialog', { name: 'Crear iniciativas es Pro' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('treats users with no session as non-Pro', async () => {
    const user = userEvent.setup();
    mockUseAuthSession.mockReturnValue({ session: null });
    render(<CommunityTab />);
    await user.click(screen.getByRole('button', { name: /Crear iniciativa/ }));
    expect(screen.getByRole('dialog', { name: 'Crear iniciativas es Pro' })).toBeInTheDocument();
  });

  it.each([
    ['Pro plan', { plan: 'pro', isFounder: false, role: 'user' }],
    ['founder', { plan: 'free', isFounder: true, role: 'user' }],
    ['admin', { plan: 'free', isFounder: false, role: 'admin' }],
  ])('opens the creation sheet for a %s without a Pro label', async (_label, user_) => {
    const user = userEvent.setup();
    sessionWith(user_);
    render(<CommunityTab />);

    expect(screen.queryByText('Pro')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Crear iniciativa' }));

    expect(screen.getByRole('dialog', { name: 'Crear iniciativa' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument();
  });
});
