import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ replace: vi.fn(), useAuthSession: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mocks.useAuthSession }));
vi.mock('@/components/frogs/SapoView', () => ({ default: () => <div>sapo-view</div> }));

import SapoPage from '../page';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('SapoPage', () => {
  it('renders nothing while loading', () => {
    mocks.useAuthSession.mockReturnValue({ session: null, isLoading: true });
    const { container } = render(<SapoPage />);
    expect(container).toBeEmptyDOMElement();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('redirects to login without a session', () => {
    mocks.useAuthSession.mockReturnValue({ session: null, isLoading: false });
    render(<SapoPage />);
    expect(mocks.replace).toHaveBeenCalledWith('/login');
  });

  it('renders the view for signed-in users', () => {
    mocks.useAuthSession.mockReturnValue({ session: { user: { id: 'u' } }, isLoading: false });
    render(<SapoPage />);
    expect(screen.getByText('sapo-view')).toBeInTheDocument();
  });
});
