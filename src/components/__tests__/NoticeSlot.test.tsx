import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NoticeContent } from '@/components/NoticeSlot';

const mocks = vi.hoisted(() => ({
  pathname: vi.fn(),
  offline: vi.fn(),
  notifications: vi.fn(),
  install: vi.fn(),
  challenge: vi.fn(),
}));

vi.mock('next/navigation', () => ({ usePathname: mocks.pathname }));
vi.mock('@/components/OfflineBanner', () => ({ useOfflineNotice: mocks.offline }));
vi.mock('@/components/NotificationBanner', () => ({ useNotificationNotice: mocks.notifications }));
vi.mock('@/components/InstallPrompt', () => ({ useInstallNotice: mocks.install }));
vi.mock('@/components/ActiveChallengeBanner', () => ({ useChallengeNotice: mocks.challenge }));

import NoticeSlot, { pickNotice } from '../NoticeSlot';

const makeNotice = (id: string, extra: Partial<NoticeContent> = {}): NoticeContent => ({
  id,
  message: `mensaje ${id}`,
  ...extra,
});

describe('pickNotice', () => {
  it('returns the first non-null candidate', () => {
    const first = makeNotice('a');
    expect(pickNotice([null, first, makeNotice('b')])).toBe(first);
  });

  it('returns null when there are no candidates', () => {
    expect(pickNotice([null, null])).toBeNull();
  });
});

describe('NoticeSlot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname.mockReturnValue('/feed');
    mocks.offline.mockReturnValue(null);
    mocks.notifications.mockReturnValue(null);
    mocks.install.mockReturnValue(null);
    mocks.challenge.mockReturnValue(null);
  });

  it('renders nothing when no notice is active', () => {
    const { container } = render(<NoticeSlot />);
    expect(container).toBeEmptyDOMElement();
  });

  it('prefers offline over every other notice and renders only one', () => {
    mocks.offline.mockReturnValue(makeNotice('offline', { urgent: true }));
    mocks.notifications.mockReturnValue(makeNotice('notifications'));
    mocks.install.mockReturnValue(makeNotice('install'));
    mocks.challenge.mockReturnValue(makeNotice('challenge'));

    render(<NoticeSlot />);

    expect(screen.getAllByTestId('notice-slot')).toHaveLength(1);
    expect(screen.getByText('mensaje offline')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('prefers the notification banner over install and challenge', () => {
    mocks.notifications.mockReturnValue(makeNotice('notifications'));
    mocks.install.mockReturnValue(makeNotice('install'));
    mocks.challenge.mockReturnValue(makeNotice('challenge'));

    render(<NoticeSlot />);

    expect(screen.getByText('mensaje notifications')).toBeInTheDocument();
    expect(screen.queryByText('mensaje install')).toBeNull();
    expect(screen.queryByText('mensaje challenge')).toBeNull();
  });

  it('prefers install over the challenge', () => {
    mocks.install.mockReturnValue(makeNotice('install'));
    mocks.challenge.mockReturnValue(makeNotice('challenge'));

    render(<NoticeSlot />);

    expect(screen.getByText('mensaje install')).toBeInTheDocument();
    expect(screen.queryByText('mensaje challenge')).toBeNull();
  });

  it('shows the challenge only on the feed', () => {
    mocks.challenge.mockReturnValue(makeNotice('challenge'));

    const { rerender } = render(<NoticeSlot />);
    expect(screen.getByText('mensaje challenge')).toBeInTheDocument();

    mocks.pathname.mockReturnValue('/habits');
    rerender(<NoticeSlot />);
    expect(screen.queryByText('mensaje challenge')).toBeNull();
  });

  it('falls through to the next notice when a higher one disappears', () => {
    mocks.notifications.mockReturnValue(makeNotice('notifications'));
    mocks.install.mockReturnValue(makeNotice('install'));

    const { rerender } = render(<NoticeSlot />);
    expect(screen.getByText('mensaje notifications')).toBeInTheDocument();

    mocks.notifications.mockReturnValue(null);
    rerender(<NoticeSlot />);
    expect(screen.getByText('mensaje install')).toBeInTheDocument();
  });

  it('runs the single action and dismiss handlers', async () => {
    const onClick = vi.fn();
    const onDismiss = vi.fn();
    mocks.install.mockReturnValue(
      makeNotice('install', { action: { label: 'Instalar', onClick }, onDismiss }),
    );

    render(<NoticeSlot />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Instalar' }));
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('omits the dismiss button for notices that cannot be dismissed', () => {
    mocks.offline.mockReturnValue(makeNotice('offline'));
    render(<NoticeSlot />);
    expect(screen.queryByRole('button', { name: 'Cerrar aviso' })).toBeNull();
  });
});
