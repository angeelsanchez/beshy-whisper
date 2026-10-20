import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  useHabitLinks: vi.fn(),
  requestLink: vi.fn(),
  deleteLink: vi.fn(),
  dismissUpgrade: vi.fn(),
  submitResult: { value: null as boolean | null },
}));

vi.mock('@/hooks/useHabitLinks', () => ({ useHabitLinks: mocks.useHabitLinks }));
vi.mock('@/components/Avatar', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }));
vi.mock('@/components/HabitLinkRequestModal', () => ({
  default: ({
    isOpen,
    onSubmit,
  }: {
    isOpen: boolean;
    onSubmit: (responderId: string, habitId: string, message?: string) => Promise<boolean>;
  }) =>
    isOpen ? (
      <button
        type="button"
        onClick={async () => {
          mocks.submitResult.value = await onSubmit('u2', 'h1', 'hola');
        }}
      >
        Enviar solicitud
      </button>
    ) : null,
}));

import HabitLinkSection from '../HabitLinkSection';

const ME = 'u1';
const partner = { name: 'Ana', alias: 'ana', profile_photo_url: null };

function hookState(overrides: Record<string, unknown> = {}): void {
  mocks.useHabitLinks.mockReturnValue({
    links: [],
    loading: false,
    requestLink: mocks.requestLink,
    deleteLink: mocks.deleteLink,
    upgradeMessage: null,
    dismissUpgrade: mocks.dismissUpgrade,
    ...overrides,
  });
}

function renderSection(): void {
  render(<HabitLinkSection habitId="h1" habits={[]} currentUserId={ME} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.submitResult.value = null;
  hookState();
});

describe('HabitLinkSection', () => {
  it('shows a loading line while links load', () => {
    hookState({ loading: true });
    renderSection();
    expect(screen.getByText('Cargando...')).toBeInTheDocument();
  });

  it('lists active partners and pending invitations for this habit', async () => {
    hookState({
      links: [
        { id: 'a', status: 'accepted', requester_id: ME, responder_id: 'u2', requester_habit_id: 'h1', responder_habit_id: 'h9', requester: partner, responder: partner, partner_completed_today: true },
        { id: 'p', status: 'pending', requester_id: ME, responder_id: 'u3', requester_habit_id: 'h1', responder_habit_id: null, requester: partner, responder: { ...partner, name: 'Luis' }, partner_completed_today: false },
      ],
    });
    renderSection();
    expect(screen.getByText('1 activo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Compañero de hábito/ }));
    expect(screen.getByText('Ha completado hoy')).toBeInTheDocument();
    expect(screen.getByText('Solicitud enviada')).toBeInTheDocument();
  });

  it('unlinks through the hook', async () => {
    mocks.deleteLink.mockResolvedValue(true);
    hookState({
      links: [
        { id: 'a', status: 'accepted', requester_id: 'u2', responder_id: ME, requester_habit_id: 'h9', responder_habit_id: 'h1', requester: partner, responder: partner, partner_completed_today: false },
      ],
    });
    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /Compañero de hábito/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Desvincular' }));
    expect(mocks.deleteLink).toHaveBeenCalledWith('a');
  });

  it('closes the request modal when the plan limit asks for an upgrade', async () => {
    mocks.requestLink.mockResolvedValue('upgrade');
    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /Compañero de hábito/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Invitar a alguien' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(mocks.requestLink).toHaveBeenCalledWith('u2', 'h1', 'hola');
    await waitFor(() => expect(mocks.submitResult.value).toBe(true));
  });

  it('keeps the modal open (returns false) when the request fails', async () => {
    mocks.requestLink.mockResolvedValue('failed');
    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /Compañero de hábito/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Invitar a alguien' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    await waitFor(() => expect(mocks.submitResult.value).toBe(false));
  });

  it('shows UpgradePrompt with the server message and dismisses it', async () => {
    hookState({ upgradeMessage: 'Con Base tienes 1 partner de hábito.' });
    renderSection();
    expect(screen.getByRole('dialog', { name: 'Esta función es de Plus/Pro' })).toBeInTheDocument();
    expect(screen.getByText('Con Base tienes 1 partner de hábito.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(mocks.dismissUpgrade).toHaveBeenCalled();
  });
});
