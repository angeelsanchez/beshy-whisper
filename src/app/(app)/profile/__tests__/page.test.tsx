import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
// La primera carga del page (imports + efectos encadenados) supera a veces el 1 s por defecto.
const WAIT_MS = 4000;

// Objetos estables: los efectos de carga dependen de session y router.
const { authValue, routerValue, viewed, supabaseCalls, tableRows } = vi.hoisted(() => ({
  supabaseCalls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  tableRows: { entries: [] as unknown[] },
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
vi.mock('@/components/StartDmButton', () => ({ default: () => <button type="button">Enviar mensaje</button> }));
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
    if (table === 'entries') return { data: tableRows.entries, error: null };
    return { data: [], error: null };
  };
  const builder = (table: string) => {
    const b: Record<string, unknown> = {};
    supabaseCalls.push({ table, method: 'from', args: [] });
    for (const m of ['select', 'eq', 'in', 'order', 'gte', 'lt']) {
      b[m] = (...args: unknown[]) => {
        supabaseCalls.push({ table, method: m, args });
        return b;
      };
    }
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
    await waitFor(() => expect(screen.queryByText('Cargando whispers…')).not.toBeInTheDocument());
    expect(screen.queryByText('No puedes ver este perfil.')).not.toBeInTheDocument();
  });
});

describe('Profile page · own entries (private included)', () => {
  const OWN_ENTRIES = [
    {
      id: 'e-private', mensaje: 'Mi susurro privado', fecha: '2026-10-20T21:00:00.000Z', franja: 'NOCHE',
      is_private: true, mood: null, edited: false, objectives: [],
    },
    {
      id: 'e-day', mensaje: 'Un día público', fecha: '2026-10-20T09:00:00.000Z', franja: 'DIA',
      is_private: false, mood: null, edited: false,
      objectives: [{ id: 'o1', entry_id: 'e-day', text: 'Leer', done: true }],
    },
  ];

  function stubOwnFetch(ownOk = true): ReturnType<typeof vi.fn> {
    const fetchMock = vi.fn((url: string) => {
      if (url === '/api/blocks') return Promise.resolve(jsonResponse({ blocked: [], blockedBy: [] }));
      if (url.startsWith('/api/user/entries')) {
        return Promise.resolve(ownOk
          ? jsonResponse({ entries: OWN_ENTRIES, windowStart: null })
          : ({ ok: false, status: 500, json: async () => ({}) } as unknown as Response));
      }
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  beforeEach(() => {
    resetBlockedUsersCache();
    supabaseCalls.length = 0;
    tableRows.entries = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the owner\'s whispers through the API so private ones count and show', async () => {
    viewed.userId = ME;
    const fetchMock = stubOwnFetch();
    render(<Profile />);

    expect(await screen.findByText('Mi susurro privado', undefined, { timeout: WAIT_MS })).toBeInTheDocument();
    expect(screen.getByText(/2 whispers/)).toBeInTheDocument();
    expect(screen.queryByText('Aún no has publicado whispers.')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/user/entries?fields=list'))).toBe(true);
    expect(supabaseCalls.some(call => call.table === 'entries')).toBe(false);
  });

  it('shows the load error instead of an empty profile when the API fails', async () => {
    viewed.userId = ME;
    stubOwnFetch(false);
    render(<Profile />);

    expect(await screen.findByText(/Error al cargar los whispers/, undefined, { timeout: WAIT_MS })).toBeInTheDocument();
  });

  it('keeps reading other users\' profiles with the anon key, public entries only', async () => {
    viewed.userId = OTHER;
    tableRows.entries = [
      { id: 'p1', mensaje: 'Algo público', fecha: '2026-10-20T09:00:00.000Z', franja: 'NOCHE', is_private: false, mood: null },
    ];
    stubOwnFetch();
    render(<Profile />);

    expect(await screen.findByText('Algo público', undefined, { timeout: WAIT_MS })).toBeInTheDocument();
    expect(supabaseCalls).toContainEqual({ table: 'entries', method: 'eq', args: ['is_private', false] });
    // The owner's own whispers (incl. private) never leak into someone else's profile.
    expect(screen.queryByText('Mi susurro privado')).not.toBeInTheDocument();
  });
});

describe('Profile page · actions that depend on mutual follow', () => {
  function stubRelation(relation: unknown, ok = true): ReturnType<typeof vi.fn> {
    const fetchMock = vi.fn((url: string) => {
      if (url === '/api/blocks') return Promise.resolve(jsonResponse({ blocked: [], blockedBy: [] }));
      if (url.startsWith('/api/follows/relation')) return Promise.resolve(jsonResponse(relation, ok));
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  async function renderOther(): Promise<void> {
    render(<Profile />);
    await waitFor(() => expect(screen.getByText(/Visitando/)).toBeInTheDocument(), { timeout: WAIT_MS });
  }

  beforeEach(() => {
    resetBlockedUsersCache();
    viewed.userId = OTHER;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('without mutual follow: no DM button, no town link, and a calm explanation', async () => {
    const fetchMock = stubRelation({ mutual: false, canMessage: false, canVisitTown: false });
    await renderOther();

    expect(await screen.findByText('Para escribiros, tenéis que seguiros mutuamente.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar mensaje' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Su pueblo' })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === `/api/follows/relation?targetUserId=${OTHER}`)).toBe(true);
  });

  it('mutual follow with visits open: DM and town link', async () => {
    stubRelation({ mutual: true, canMessage: true, canVisitTown: true });
    await renderOther();

    expect(await screen.findByRole('link', { name: 'Su pueblo' })).toHaveAttribute('href', `/pueblo?visitar=${OTHER}`);
    expect(screen.getByRole('button', { name: 'Enviar mensaje' })).toBeInTheDocument();
    expect(screen.queryByText('Para escribiros, tenéis que seguiros mutuamente.')).not.toBeInTheDocument();
  });

  it('mutual follow with visits closed: DM yes, town link hidden', async () => {
    stubRelation({ mutual: true, canMessage: true, canVisitTown: false });
    await renderOther();

    expect(await screen.findByRole('button', { name: 'Enviar mensaje' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Su pueblo' })).not.toBeInTheDocument();
  });

  it('if the relation cannot be checked, keeps the DM button (the server decides) and hides the town link', async () => {
    stubRelation({ error: 'x' }, false);
    await renderOther();

    expect(await screen.findByRole('button', { name: 'Enviar mensaje' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Su pueblo' })).not.toBeInTheDocument();
    expect(screen.queryByText('Para escribiros, tenéis que seguiros mutuamente.')).not.toBeInTheDocument();
  });

  it('the own profile links to Ayuda and never asks for a relation', async () => {
    viewed.userId = ME;
    const fetchMock = stubRelation({ mutual: true, canMessage: true, canVisitTown: true });
    render(<Profile />);

    expect(await screen.findByRole('link', { name: 'Ayuda' }, { timeout: WAIT_MS })).toHaveAttribute('href', '/ayuda');
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/follows/relation'))).toBe(false);
  });
});
