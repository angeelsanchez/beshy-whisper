import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
// La primera carga del page (imports + efectos encadenados) supera a veces el 1 s por defecto.
const WAIT_MS = 4000;

// Objetos estables: los efectos de carga dependen de session y router.
const { authValue, routerValue, viewed } = vi.hoisted(() => ({
  authValue: {
    session: { user: { id: '11111111-1111-4111-8111-111111111111', name: 'Yo' } },
    status: 'authenticated',
    isAuthenticated: true,
  },
  routerValue: { push: () => undefined },
  viewed: { userId: '22222222-2222-4222-8222-222222222222' },
}));

vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => authValue }));
vi.mock('next/navigation', () => ({ useRouter: () => routerValue }));
vi.mock('next-auth/react', () => ({ signOut: vi.fn() }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/hooks/useActivityData', () => ({ useActivityData: () => ({ streak: 0 }) }));
vi.mock('@/context/ThemeContext', () => ({ useTheme: () => ({ isDay: true }) }));
vi.mock('@/components/SearchParamsWrapper', async () => {
  const React = await import('react');
  return {
    SearchParamsWrapper: ({ onUserIdChange }: { onUserIdChange: (id: string | null) => void }) => {
      React.useEffect(() => onUserIdChange(viewed.userId), [onUserIdChange]);
      return null;
    },
  };
});
vi.mock('@/components/PullToRefresh', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/components/LikeButton', () => ({ default: () => null }));
vi.mock('@/components/RepostButton', () => ({ default: () => null }));
vi.mock('@/components/ObjectivesList', () => ({ default: () => null }));
vi.mock('@/components/OnThisDaySection', () => ({ default: () => null }));
vi.mock('@/components/FollowButton', () => ({ default: () => null }));
vi.mock('@/components/FollowCounts', () => ({ default: () => null }));
vi.mock('@/components/StartDmButton', () => ({ default: () => null }));
vi.mock('@/components/FollowListModal', () => ({ default: () => null }));
vi.mock('@/components/Avatar', () => ({ default: () => null }));
vi.mock('@/components/StatsSection', () => ({ default: () => null }));
vi.mock('@/components/PlanStatusCard', () => ({ default: () => null }));
vi.mock('@/components/UserSafetyActions', () => ({ default: () => null }));

vi.mock('@/lib/supabase', () => {
  const result = (table: string) => {
    if (table === 'users') {
      return {
        data: { id: '22222222-2222-4222-8222-222222222222', alias: 'otra', bsy_id: 'BSY9', name: 'Otra Persona', profile_photo_url: null, bio: null },
        error: null,
      };
    }
    return { data: [], error: null };
  };
  const builder = (table: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'order', 'gte', 'lt']) b[m] = () => b;
    b.single = () => Promise.resolve(result(table));
    b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(result(table)).then(ok, ko);
    return b;
  };
  return { supabase: { from: builder } };
});

import Profile from '../page';
import { resetBlockedUsersCache } from '@/hooks/useBlockedUsers';

const jsonResponse = (body: unknown, ok = true): Response =>
  ({ ok, json: async () => body }) as unknown as Response;

function stubFetch(blocks: { blocked: string[]; blockedBy: string[] }, unblockOk = true): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/blocks') return Promise.resolve(jsonResponse(blocks));
    if (url === `/api/blocks/${OTHER}` && init?.method === 'DELETE') {
      return Promise.resolve(unblockOk ? jsonResponse({ blocked: false }) : jsonResponse({ error: 'x' }, false));
    }
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('Profile page · blocked users', () => {
  beforeEach(() => {
    resetBlockedUsersCache();
    viewed.userId = OTHER;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the profile normally when there is no block', async () => {
    stubFetch({ blocked: [], blockedBy: [] });
    render(<Profile />);
    // "Visitando" solo aparece con el perfil ajeno ya cargado (evita el render
    // intermedio del perfil propio, que se desmonta al cambiar de usuario).
    await waitFor(() => {
      expect(screen.getByText(/Visitando/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Otra Persona' })).toBeInTheDocument();
    }, { timeout: WAIT_MS });
    expect(screen.queryByText('No puedes ver este perfil.')).not.toBeInTheDocument();
  });

  it('hides the profile and offers unblocking when the viewer blocked the owner', async () => {
    const fetchMock = stubFetch({ blocked: [OTHER], blockedBy: [] });
    render(<Profile />);

    expect(await screen.findByText('No puedes ver este perfil.', undefined, { timeout: WAIT_MS })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Otra Persona' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));

    // "Visitando" solo aparece con el perfil ajeno ya cargado (evita el render
    // intermedio del perfil propio, que se desmonta al cambiar de usuario).
    await waitFor(() => {
      expect(screen.getByText(/Visitando/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Otra Persona' })).toBeInTheDocument();
    }, { timeout: WAIT_MS });
    expect(fetchMock).toHaveBeenCalledWith(`/api/blocks/${OTHER}`, { method: 'DELETE' });
  });

  it('hides the profile without an unblock option when the owner blocked the viewer', async () => {
    stubFetch({ blocked: [], blockedBy: [OTHER] });
    render(<Profile />);

    expect(await screen.findByText('No puedes ver este perfil.', undefined, { timeout: WAIT_MS })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desbloquear' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Otra Persona' })).not.toBeInTheDocument();
  });

  it('keeps the profile hidden and explains when unblocking fails', async () => {
    stubFetch({ blocked: [OTHER], blockedBy: [] }, false);
    render(<Profile />);

    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear' }, { timeout: WAIT_MS }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo desbloquear. Inténtalo de nuevo.');
    expect(screen.getByText('No puedes ver este perfil.')).toBeInTheDocument();
  });

  it('never hides the viewer\'s own profile', async () => {
    viewed.userId = ME;
    stubFetch({ blocked: [ME], blockedBy: [ME] });
    render(<Profile />);
    await waitFor(() => expect(screen.queryByText('Cargando susurros...')).not.toBeInTheDocument());
    expect(screen.queryByText('No puedes ver este perfil.')).not.toBeInTheDocument();
  });
});
