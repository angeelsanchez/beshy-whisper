import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const replace = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ value: { session: { user: { id: 'u1' } } as unknown, isLoading: false } }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('next/dynamic', () => ({
  default: (loader: () => Promise<unknown>) => {
    void loader;
    return () => <div>dynamic-panel</div>;
  },
}));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => auth.value }));
vi.mock('@/components/ThemePreferencePanel', () => ({ default: () => <div>theme-panel</div> }));

import SettingsPage from '../page';

beforeEach(() => {
  vi.clearAllMocks();
  auth.value = { session: { user: { id: 'u1' } }, isLoading: false };
});

describe('SettingsPage', () => {
  it('renders theme, notifications, privacy and help sections', () => {
    render(<SettingsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeInTheDocument();
    expect(screen.getByText('theme-panel')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Notificaciones' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Privacidad' })).toBeInTheDocument();
    expect(screen.getAllByText('dynamic-panel')).toHaveLength(2);
  });

  it('links to help and legal pages', () => {
    render(<SettingsPage />);
    expect(screen.getByRole('link', { name: 'Términos de uso' })).toHaveAttribute('href', '/legal/terminos');
    expect(screen.getByRole('link', { name: 'Política de privacidad' })).toHaveAttribute('href', '/legal/privacidad');
    expect(screen.getByRole('link', { name: 'Cookies' })).toHaveAttribute('href', '/legal/cookies');
    expect(screen.getByRole('link', { name: 'Planes y precios' })).toHaveAttribute('href', '/precios');
  });

  it('renders nothing while the session loads', () => {
    auth.value = { session: null, isLoading: true };
    const { container } = render(<SettingsPage />);
    expect(container).toBeEmptyDOMElement();
    expect(replace).not.toHaveBeenCalled();
  });

  it('sends visitors to login', () => {
    auth.value = { session: null, isLoading: false };
    const { container } = render(<SettingsPage />);
    expect(container).toBeEmptyDOMElement();
    expect(replace).toHaveBeenCalledWith('/login');
  });
});
