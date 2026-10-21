import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  useAuthSession: vi.fn(),
  useConversations: vi.fn(),
}));

vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mocks.useAuthSession }));
vi.mock('@/hooks/useConversations', () => ({ useConversations: mocks.useConversations }));
vi.mock('@/hooks/useDailyPostStatus', () => ({ useDailyPostStatus: () => ({ contextualMissingCount: 0, loading: false }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/feed' }));
vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));
vi.mock('@/components/Feed', () => ({ default: () => <div data-testid="feed" /> }));
vi.mock('@/components/PullToRefresh', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import FeedPage from '../page';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useConversations.mockReturnValue({ totalUnread: 0 });
});

describe('FeedPage header', () => {
  it('shows the envelope to messages for signed-in users', () => {
    mocks.useAuthSession.mockReturnValue({ session: { user: { id: 'u1' } }, status: 'authenticated' });
    render(<FeedPage />);
    expect(screen.getByRole('link', { name: 'Mensajes' })).toHaveAttribute('href', '/messages');
    expect(screen.getByRole('link', { name: 'Buscar usuarios' })).toHaveAttribute('href', '/search');
    expect(mocks.useConversations).toHaveBeenCalledWith('u1');
  });

  it('announces unread messages on the envelope', () => {
    mocks.useAuthSession.mockReturnValue({ session: { user: { id: 'u1' } }, status: 'authenticated' });
    mocks.useConversations.mockReturnValue({ totalUnread: 1 });
    render(<FeedPage />);
    expect(screen.getByRole('link', { name: 'Mensajes, 1 mensaje sin leer' })).toBeInTheDocument();
  });

  it('sits its fixed header below the focus status bar when one is shown', () => {
    mocks.useAuthSession.mockReturnValue({ session: { user: { id: 'u1' } }, status: 'authenticated' });
    render(<FeedPage />);
    expect(screen.getByRole('banner').className).toContain('top-[var(--focus-bar-h,0px)]');
  });

  it('hides the envelope and shows login without a session', () => {
    mocks.useAuthSession.mockReturnValue({ session: null, status: 'unauthenticated' });
    render(<FeedPage />);
    expect(screen.queryByRole('link', { name: /Mensajes/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });
});
