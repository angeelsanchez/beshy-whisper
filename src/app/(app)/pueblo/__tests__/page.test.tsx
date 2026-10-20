import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  params: new URLSearchParams(),
  auth: { session: null as unknown, isLoading: false },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }), useSearchParams: () => mocks.params }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => mocks.auth }));
vi.mock('@/components/town/TownView', () => ({ default: () => <p>own town</p> }));
vi.mock('@/components/town/TownVisit', () => ({ default: ({ userId }: { userId: string }) => <p>visit {userId}</p> }));

import PuebloPage from '@/app/(app)/pueblo/page';

const FRIEND = '660e8400-e29b-41d4-a716-446655440001';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params = new URLSearchParams();
  mocks.auth = { session: { user: { id: 'me' } }, isLoading: false };
});

describe('/pueblo page', () => {
  it('redirects guests to login', () => {
    mocks.auth = { session: null, isLoading: false };
    const { container } = render(<PuebloPage />);
    expect(container.innerHTML).toBe('');
    expect(mocks.replace).toHaveBeenCalledWith('/login');
  });

  it('renders nothing while loading', () => {
    mocks.auth = { session: null, isLoading: true };
    render(<PuebloPage />);
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('shows the own town, or a visit for a valid ?visitar= id only', () => {
    const { unmount } = render(<PuebloPage />);
    expect(screen.getByText('own town')).toBeDefined();
    unmount();
    mocks.params = new URLSearchParams(`visitar=${FRIEND}`);
    const { unmount: u2 } = render(<PuebloPage />);
    expect(screen.getByText(`visit ${FRIEND}`)).toBeDefined();
    u2();
    mocks.params = new URLSearchParams('visitar=../../admin');
    render(<PuebloPage />);
    expect(screen.getByText('own town')).toBeDefined();
  });
});
