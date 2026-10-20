import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  useAuthSession: vi.fn(),
  usePathname: vi.fn(),
  useDailyPostStatus: vi.fn(),
  useConversations: vi.fn(),
}));

vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mocks.useAuthSession }));
vi.mock('@/hooks/useDailyPostStatus', () => ({ useDailyPostStatus: mocks.useDailyPostStatus }));
vi.mock('@/hooks/useConversations', () => ({ useConversations: mocks.useConversations }));
vi.mock('next/navigation', () => ({ usePathname: mocks.usePathname }));

import AdaptiveNavigation, { isNavItemActive, unreadMessagesLabel } from '../AdaptiveNavigation';

const SESSION = { user: { id: 'u1' } };

function setup({
  session = SESSION as typeof SESSION | null,
  pathname = '/feed',
  unread = 0,
  missing = 0,
}: {
  session?: typeof SESSION | null;
  pathname?: string;
  unread?: number;
  missing?: number;
} = {}): void {
  mocks.useAuthSession.mockReturnValue({ session });
  mocks.usePathname.mockReturnValue(pathname);
  mocks.useConversations.mockReturnValue({ totalUnread: unread });
  mocks.useDailyPostStatus.mockReturnValue({ contextualMissingCount: missing, loading: false });
}

function bottomBar(): HTMLElement {
  return screen.getAllByRole('navigation', { name: 'Navegación principal' })[0];
}

function rail(): HTMLElement {
  return screen.getAllByRole('navigation', { name: 'Navegación principal' })[1];
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
});

describe('AdaptiveNavigation', () => {
  it('shows Feed · Hoy · Crear · Pueblo · Perfil in the bottom bar, without Mensajes', () => {
    setup();
    render(<AdaptiveNavigation />);
    const links = within(bottomBar()).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('aria-label'))).toEqual(['Feed', 'Hoy', 'Crear', 'Pueblo', 'Perfil']);
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/feed', '/habits', '/create', '/pueblo', '/profile']);
  });

  it('adds Mensajes to the desktop rail', () => {
    setup();
    render(<AdaptiveNavigation />);
    const messages = within(rail()).getByRole('link', { name: 'Mensajes' });
    expect(messages).toHaveAttribute('href', '/messages');
  });

  it('announces unread messages on the rail link', () => {
    setup({ unread: 3 });
    render(<AdaptiveNavigation />);
    expect(within(rail()).getByRole('link', { name: 'Mensajes, 3 mensajes sin leer' })).toBeInTheDocument();
  });

  it('announces pending whispers on Crear', () => {
    setup({ missing: 2 });
    render(<AdaptiveNavigation />);
    expect(within(bottomBar()).getByRole('link', { name: 'Crear, 2 whispers pendientes' })).toBeInTheDocument();
  });

  it('hides the pending dot for guests', () => {
    sessionStorage.setItem('isGuest', 'true');
    setup({ missing: 2 });
    render(<AdaptiveNavigation />);
    expect(within(bottomBar()).getByRole('link', { name: 'Crear' })).toBeInTheDocument();
  });

  it.each([
    ['/habits', 'Hoy'],
    ['/habits/new', 'Hoy'],
    ['/sapo', 'Hoy'],
    ['/focus', 'Hoy'],
    ['/pueblo', 'Pueblo'],
    ['/profile/settings', 'Perfil'],
  ])('marks %s as part of %s', (pathname, label) => {
    setup({ pathname });
    render(<AdaptiveNavigation />);
    expect(within(bottomBar()).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    expect(within(bottomBar()).getAllByRole('link').filter((l) => l.hasAttribute('aria-current'))).toHaveLength(1);
  });

  it('marks Mensajes active on /messages', () => {
    setup({ pathname: '/messages/abc' });
    render(<AdaptiveNavigation />);
    expect(within(rail()).getByRole('link', { name: 'Mensajes' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows Feed · Crear · Ingresar without a session', () => {
    setup({ session: null });
    render(<AdaptiveNavigation />);
    expect(within(bottomBar()).getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual([
      'Feed',
      'Crear',
      'Ingresar',
    ]);
    expect(within(rail()).queryByRole('link', { name: 'Mensajes' })).not.toBeInTheDocument();
  });

  it.each(['/login', '/'])('renders nothing on %s', (pathname) => {
    setup({ pathname });
    const { container } = render(<AdaptiveNavigation />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('isNavItemActive', () => {
  it('matches the href, its subpaths and extra prefixes, but not lookalikes', () => {
    const item = { href: '/habits', alsoActiveOn: ['/sapo'] };
    expect(isNavItemActive('/habits', item)).toBe(true);
    expect(isNavItemActive('/habits/edit/1', item)).toBe(true);
    expect(isNavItemActive('/sapo', item)).toBe(true);
    expect(isNavItemActive('/habitsx', item)).toBe(false);
    expect(isNavItemActive('/feed', { href: '/feed' })).toBe(true);
  });
});

describe('unreadMessagesLabel', () => {
  it('uses singular and plural', () => {
    expect(unreadMessagesLabel(1)).toBe('1 mensaje sin leer');
    expect(unreadMessagesLabel(4)).toBe('4 mensajes sin leer');
  });
});
