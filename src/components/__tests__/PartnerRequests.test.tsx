import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  respondToLink: vi.fn(),
  deleteLink: vi.fn(),
  dismissUpgrade: vi.fn(),
  state: { upgradeMessage: null as string | null },
}));

vi.mock('@/hooks/useHabitLinks', () => ({
  useHabitLinks: () => ({
    pendingReceived: [{ id: 'l1' }],
    pendingSent: [],
    respondToLink: mocks.respondToLink,
    deleteLink: mocks.deleteLink,
    upgradeMessage: mocks.state.upgradeMessage,
    dismissUpgrade: mocks.dismissUpgrade,
  }),
}));

vi.mock('@/components/HabitLinkPendingList', () => ({
  default: ({ onRespond }: { onRespond: (id: string, a: 'accept' | 'decline') => Promise<boolean> }) => (
    <button type="button" onClick={async () => { const ok = await onRespond('l1', 'accept'); document.body.dataset.ok = String(ok); }}>
      aceptar
    </button>
  ),
}));

vi.mock('@/components/UpgradePrompt', () => ({
  default: ({ open, message }: { open: boolean; message?: string }) => (open ? <div role="dialog">{message}</div> : null),
}));

import PartnerRequests from '../PartnerRequests';

describe('PartnerRequests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.upgradeMessage = null;
    delete document.body.dataset.ok;
  });

  it('maps the hook result to a boolean for the pending list', async () => {
    mocks.respondToLink.mockResolvedValueOnce('ok');
    render(<PartnerRequests />);
    await userEvent.click(screen.getByRole('button', { name: 'aceptar' }));
    expect(mocks.respondToLink).toHaveBeenCalledWith('l1', 'accept');
    expect(document.body.dataset.ok).toBe('true');
  });

  it('treats an upgrade answer as not accepted', async () => {
    mocks.respondToLink.mockResolvedValueOnce('upgrade');
    render(<PartnerRequests />);
    await userEvent.click(screen.getByRole('button', { name: 'aceptar' }));
    expect(document.body.dataset.ok).toBe('false');
  });

  it('shows the upgrade prompt when the plan limit is reached', () => {
    mocks.state.upgradeMessage = 'Tu plan permite 1 partner.';
    render(<PartnerRequests />);
    expect(screen.getByRole('dialog')).toHaveTextContent('Tu plan permite 1 partner.');
  });
});
