import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const replace = vi.hoisted(() => vi.fn());
const setQuery = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ value: { session: { user: { id: 'u1' } } as unknown, isLoading: false } }));
const search = vi.hoisted(() => ({
  value: { users: [] as unknown[], total: 0, loading: false, query: '', hasMore: false, setQuery, loadMore: vi.fn() },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => auth.value }));
vi.mock('@/hooks/useUserSearch', () => ({ useUserSearch: () => search.value }));
vi.mock('@/components/Avatar', () => ({ default: () => <span>avatar</span> }));
vi.mock('@/components/FollowButton', () => ({ default: () => <button>Seguir</button> }));

import SearchPage from '../page';

beforeEach(() => {
  vi.clearAllMocks();
  auth.value = { session: { user: { id: 'u1' } }, isLoading: false };
  search.value = { users: [], total: 0, loading: false, query: '', hasMore: false, setQuery, loadMore: vi.fn() };
});

describe('SearchPage clear button', () => {
  it('shows no clear button while the field is empty', () => {
    render(<SearchPage />);
    expect(screen.queryByRole('button', { name: 'Limpiar búsqueda' })).not.toBeInTheDocument();
  });

  it('renders exactly one clear button and hides the native one', () => {
    search.value = { ...search.value, query: 'Bruno' };
    render(<SearchPage />);
    expect(screen.getAllByRole('button', { name: 'Limpiar búsqueda' })).toHaveLength(1);
    const input = screen.getByRole('searchbox', { name: 'Buscar usuarios' });
    expect(input.className).toContain('[&::-webkit-search-cancel-button]:appearance-none');
    expect(input.className).toContain('appearance-none');
  });

  it('clears the query with our button', async () => {
    search.value = { ...search.value, query: 'Bruno' };
    render(<SearchPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(setQuery).toHaveBeenCalledWith('');
  });

  it('keeps the search icon inside the field', () => {
    const { container } = render(<SearchPage />);
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });
});

describe('SearchPage states', () => {
  it('redirects visitors to login', () => {
    auth.value = { session: null, isLoading: false };
    render(<SearchPage />);
    expect(replace).toHaveBeenCalledWith('/login');
  });

  it('shows results count with correct plural', () => {
    search.value = {
      ...search.value,
      query: 'a',
      total: 1,
      users: [{ id: 'x', name: 'Bruno', alias: 'b', bsy_id: 'BSY1', profile_photo_url: null, bio: null }],
    };
    render(<SearchPage />);
    expect(screen.getByText('1 usuario encontrado')).toBeInTheDocument();
  });
});
