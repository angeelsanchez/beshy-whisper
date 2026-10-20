import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  params: new URLSearchParams(),
  auth: { session: null as unknown, isLoading: false },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }), useSearchParams: () => mocks.params }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => mocks.auth }));
vi.mock('@/components/focus/FocusView', () => ({
  default: ({ requestedTarget }: { requestedTarget: string | null }) => <p>focus {String(requestedTarget)}</p>,
}));

import FocusPage from '@/app/(app)/focus/page';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params = new URLSearchParams();
  mocks.auth = { session: { user: { id: 'me' } }, isLoading: false };
});

describe('/focus page', () => {
  it('redirects guests to login and waits while loading', () => {
    mocks.auth = { session: null, isLoading: false };
    const { container, rerender } = render(<FocusPage />);
    expect(container.innerHTML).toBe('');
    expect(mocks.replace).toHaveBeenCalledWith('/login');
    mocks.auth = { session: null, isLoading: true };
    rerender(<FocusPage />);
    expect(screen.getByText('Cargando...')).toBeDefined();
  });

  it('preselects a known building from ?construir=', () => {
    mocks.params = new URLSearchParams('construir=biblioteca');
    render(<FocusPage />);
    expect(screen.getByRole('heading', { name: 'Foco' })).toBeDefined();
    expect(screen.getByText('focus lectura')).toBeDefined();
  });

  it('ignores unknown or missing buildings', () => {
    mocks.params = new URLSearchParams('construir=<script>');
    const { unmount } = render(<FocusPage />);
    expect(screen.getByText('focus null')).toBeDefined();
    unmount();
    mocks.params = new URLSearchParams();
    render(<FocusPage />);
    expect(screen.getByText('focus null')).toBeDefined();
  });
});
