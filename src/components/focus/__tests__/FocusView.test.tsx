import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FocusHistory, FocusSessionView } from '@/lib/focus-sessions';

const { mockUseHabits } = vi.hoisted(() => ({ mockUseHabits: vi.fn() }));
vi.mock('@/hooks/useHabits', () => ({ useHabits: mockUseHabits }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import FocusView from '@/components/focus/FocusView';
import { makeTown } from '@/components/town/__tests__/fixtures';
import { LAST_BUILD_TARGET_KEY } from '@/lib/build-targets';

const HABIT = '880e8400-e29b-41d4-a716-446655440000';

function session(overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'estudio', plannedMinutes: 25, startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    pausedMs: 0, pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null,
    ...overrides,
  };
}

function history(overrides: Partial<FocusHistory> = {}): FocusHistory {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: `2026-10-${String(20 - i).padStart(2, '0')}`, minutes: i === 1 ? 35 : 0 }));
  return { open: null, todayMinutes: 0, dailyCapMinutes: 240, days, sessions: [], serverNow: new Date().toISOString(), ...overrides };
}

type Handler = (init?: RequestInit) => { status: number; body: unknown };
let routes: Record<string, Handler[]>;
const fetchMock = vi.fn();

function on(key: string, handler: Handler): void {
  (routes[key] ??= []).push(handler);
}

function bodyOf(key: string): unknown[] {
  return fetchMock.mock.calls
    .filter(([url, init]) => `${(init as RequestInit | undefined)?.method ?? 'GET'} ${url}` === key)
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));
}

beforeEach(() => {
  routes = {};
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const queue = routes[key] ?? [];
    const handler = queue.length > 1 ? queue.shift() : queue[0];
    const { status, body } = handler ? handler(init) : { status: 404, body: { error: 'missing' } };
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
  });
  vi.stubGlobal('fetch', fetchMock);
  mockUseHabits.mockReturnValue({
    habits: [
      { id: HABIT, name: 'Leer', tracking_type: 'timer', is_active: true },
      { id: 'h2', name: 'Agua', tracking_type: 'quantity', is_active: true },
    ],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const ZERO = { lectura: 0, estudio: 0, trabajo: 0, creacion: 0, otro: 0 };

type User = ReturnType<typeof userEvent.setup>;

/** «Terminar» antes de tiempo pide confirmación: se confirma en la hoja. */
async function finishNow(user: User): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Terminar' }));
  const confirm = await screen.findByRole('dialog', { name: '¿Terminar ahora?' });
  await user.click(within(confirm).getByRole('button', { name: 'Terminar' }));
}

describe('FocusView', () => {
  it('shows setup, timer habits only, and the 7-day history', async () => {
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ todayMinutes: 30 }) }));
    render(<FocusView />);
    expect(await screen.findByRole('button', { name: 'Empezar a construir' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Leer' })).toBeDefined();
    expect(screen.queryByRole('option', { name: 'Agua' })).toBeNull();
    expect(screen.getByText('30 min')).toBeDefined();
    expect(screen.getByText('Ayer')).toBeDefined();
    expect(screen.getByText('35 min')).toBeDefined();
  });

  it('restores a running session after reload', async () => {
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    render(<FocusView />);
    const timer = await screen.findByRole('timer');
    expect(timer.textContent).toMatch(/^(20:01|20:00|19:59|19:58)$/);
    expect(screen.getByText('Construyendo: Escuela')).toBeDefined();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('20');
  });

  it('starts a session with the chosen kind, duration and habit', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('POST /api/focus/sessions', () => ({
      status: 201,
      body: { session: session({ kind: 'creacion', plannedMinutes: null, startedAt: new Date().toISOString() }), serverNow: new Date().toISOString() },
    }));
    render(<FocusView />);
    await user.click(await screen.findByRole('radio', { name: 'Estudio de artista' }));
    await user.click(screen.getByRole('button', { name: 'Libre' }));
    await user.selectOptions(screen.getByRole('combobox'), HABIT);
    await user.click(screen.getByRole('button', { name: 'Empezar a construir' }));
    expect(await screen.findByText('Sesión libre')).toBeDefined();
    expect(bodyOf('POST /api/focus/sessions')[0]).toEqual({ kind: 'creacion', plannedMinutes: null, habitId: HABIT });
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows the conflict error and restores the open session on 409', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('POST /api/focus/sessions', () => ({ status: 409, body: { error: 'Ya tienes una sesión de foco en curso', open: session() } }));
    render(<FocusView />);
    await user.click(await screen.findByRole('button', { name: 'Empezar a construir' }));
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(await screen.findByRole('timer')).toBeDefined();
  });

  it('pauses and resumes through the server', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('PATCH /api/focus/sessions/s1', () => ({
      status: 200,
      body: { session: session({ status: 'paused', pausedAt: new Date().toISOString() }), serverNow: new Date().toISOString() },
    }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 200, body: { session: session(), serverNow: new Date().toISOString() } }));
    render(<FocusView />);
    await user.click(await screen.findByRole('button', { name: 'Pausar' }));
    expect(await screen.findByText('En pausa')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Reanudar' }));
    expect(await screen.findByRole('button', { name: 'Pausar' })).toBeDefined();
    expect(bodyOf('PATCH /api/focus/sessions/s1')).toEqual([{ action: 'pause' }, { action: 'resume' }]);
  });

  it('asks for confirmation before abandoning', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('PATCH /api/focus/sessions/s1', () => ({
      status: 200,
      body: { session: session({ status: 'abandoned', endedAt: new Date().toISOString() }), serverNow: new Date().toISOString() },
    }));
    render(<FocusView />);
    await user.click(await screen.findByRole('button', { name: 'Abandonar sesión' }));
    await user.click(screen.getByRole('button', { name: 'Seguir' }));
    await user.click(screen.getByRole('button', { name: 'Abandonar sesión' }));
    expect(screen.getByText('¿Abandonar? No sumará; quedará en andamio.')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Sí, abandonar' }));
    expect(await screen.findByRole('button', { name: 'Empezar a construir' })).toBeDefined();
    const dialog = await screen.findByRole('dialog', { name: 'Obra en andamio' });
    expect(dialog.textContent).toContain('Queda un andamio de 5 min; nada se pierde.');
    expect(screen.getByRole('img', { name: 'Andamio de aula diminuta' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Vale' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('finishes, logs habit minutes, saves the note and publishes a private whisper', async () => {
    const user = userEvent.setup();
    const finished = session({ status: 'finished', validMinutes: 25, habitId: HABIT });
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session({ habitId: HABIT }) }) }));
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ todayMinutes: 25 }) }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 200, body: { session: finished, serverNow: new Date().toISOString() } }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 200, body: { session: { ...finished, note: 'Tema 4' }, serverNow: new Date().toISOString() } }));
    on('POST /api/habits/log', () => ({ status: 200, body: {} }));
    on('POST /api/posts/create', () => ({ status: 200, body: {} }));
    render(<FocusView />);

    await finishNow(user);
    const dialog = await screen.findByRole('dialog', { name: 'Sesión terminada' });
    expect(dialog.textContent).toContain('Tu escuela ha crecido: +25 min');
    expect(bodyOf('POST /api/habits/log')[0]).toMatchObject({ habitId: HABIT, value: 25 });

    const checkbox = screen.getByRole('checkbox', { name: 'Publicar como whisper privado' });
    expect((checkbox as HTMLInputElement).disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: '¿En qué has trabajado? (quedará como placa en tu escuela)' }), 'Tema 4');
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodyOf('PATCH /api/focus/sessions/s1')[1]).toEqual({ action: 'note', note: 'Tema 4' });
    expect(bodyOf('POST /api/posts/create')[0]).toMatchObject({ mensaje: 'Tema 4', is_private: true });
  });

  it('keeps the sheet open with the server message when the whisper cannot be published', async () => {
    const user = userEvent.setup();
    const finished = session({ status: 'finished', validMinutes: 3 });
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ todayMinutes: 240 }) }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 200, body: { session: finished, serverNow: new Date().toISOString() } }));
    on('POST /api/posts/create', () => ({ status: 409, body: { error: 'Ya has publicado tu whisper de día hoy' } }));
    render(<FocusView />);

    await finishNow(user);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.textContent).toContain('Has llegado al tope de hoy'));
    expect(bodyOf('POST /api/habits/log')).toEqual([]);
    await user.type(screen.getByRole('textbox'), 'Algo');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect((await screen.findAllByRole('alert')).some((a) => a.textContent?.includes('Ya has publicado tu whisper de día hoy'))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a save error and a load error', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 200, body: { session: session({ status: 'finished', validMinutes: 3 }), serverNow: new Date().toISOString() } }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 500, body: { error: 'Error interno' } }));
    const view = render(<FocusView />);
    await finishNow(user);
    await user.type(await screen.findByRole('textbox'), 'x');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Error interno')).toBeDefined();
    view.unmount();

    routes = {};
    on('GET /api/focus/sessions', () => ({ status: 500, body: { error: 'Error interno' } }));
    render(<FocusView />);
    expect(await screen.findByRole('alert')).toBeDefined();
  });

  it('refreshes from the server on a failed control action and when the tab becomes visible', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 409, body: { error: 'La sesión ha cambiado de estado' } }));
    render(<FocusView />);
    await user.click(await screen.findByRole('button', { name: 'Pausar' }));
    expect(await screen.findByText('La sesión ha cambiado de estado')).toBeDefined();
    const before = fetchMock.mock.calls.length;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
  });
});

describe('FocusView · qué construir', () => {
  function radio(name: string): HTMLInputElement {
    return screen.getByRole('radio', { name }) as HTMLInputElement;
  }

  it('Base without a district: the first pick becomes the district, then the session starts', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('free', { minutesByKind: ZERO }) } }));
    on('PATCH /api/town/settings', () => ({ status: 200, body: { town: makeTown('free', { minutesByKind: ZERO }, { baseDistrict: 'trabajo' }) } }));
    on('POST /api/focus/sessions', () => ({
      status: 201,
      body: { session: session({ kind: 'trabajo', startedAt: new Date().toISOString() }), serverNow: new Date().toISOString() },
    }));
    render(<FocusView />);
    await user.click(await screen.findByRole('radio', { name: 'Taller' }));
    expect(screen.getByText('Tu barrio será el taller. Podrás cambiarlo en 7 días.')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Empezar a construir' }));
    expect(await screen.findByText('Construyendo: Taller')).toBeDefined();
    expect(bodyOf('PATCH /api/town/settings')).toEqual([{ baseDistrict: 'trabajo' }]);
    expect(bodyOf('POST /api/focus/sessions')[0]).toMatchObject({ kind: 'trabajo' });
    const order = fetchMock.mock.calls.map(([url, init]) => `${(init as RequestInit | undefined)?.method ?? 'GET'} ${url}`);
    expect(order.indexOf('PATCH /api/town/settings')).toBeLessThan(order.indexOf('POST /api/focus/sessions'));
    expect(localStorage.getItem(LAST_BUILD_TARGET_KEY)).toBe('trabajo');
    expect(screen.getByText('Solar · falta 1 h para el nivel 1')).toBeDefined();
  });

  it('does not start when the district cannot be set', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('free', { minutesByKind: ZERO }) } }));
    on('PATCH /api/town/settings', () => ({ status: 409, body: { error: 'Podrás cambiar de barrio a partir del 28 de octubre' } }));
    render(<FocusView />);
    await user.click(await screen.findByRole('button', { name: 'Empezar a construir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Podrás cambiar de barrio');
    expect(bodyOf('POST /api/focus/sessions')).toEqual([]);
  });

  it('Base with a district: other buildings are locked and the district is preselected', async () => {
    localStorage.setItem(LAST_BUILD_TARGET_KEY, 'lectura');
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('free', {}, { baseDistrict: 'estudio' }) } }));
    render(<FocusView />);
    expect((await screen.findByRole('radio', { name: 'Escuela' }) as HTMLInputElement).checked).toBe(true);
    expect(radio('Biblioteca').disabled).toBe(true);
    expect(screen.queryByText(/Tu barrio será/)).toBeNull();
  });

  it('preselects the building from the link, then the remembered one', async () => {
    on('GET /api/focus/sessions', () => ({ status: 200, body: history() }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro') } }));
    localStorage.setItem(LAST_BUILD_TARGET_KEY, 'estudio');
    const view = render(<FocusView requestedTarget="creacion" />);
    expect((await screen.findByRole('radio', { name: 'Estudio de artista' }) as HTMLInputElement).checked).toBe(true);
    view.unmount();
    render(<FocusView />);
    expect((await screen.findByRole('radio', { name: 'Escuela' }) as HTMLInputElement).checked).toBe(true);
  });

  it('shows live building progress while running and the building in the history', async () => {
    on('GET /api/focus/sessions', () => ({
      status: 200,
      body: history({
        open: session(),
        sessions: [session({ id: 'old', status: 'finished', validMinutes: 25, startedAt: new Date(2026, 9, 20, 12).toISOString() })],
      }),
    }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro') } }));
    render(<FocusView />);
    expect(await screen.findByText('Construyendo: Escuela')).toBeDefined();
    expect(screen.getByText(/^Nivel 4 · faltan 54 h 5\d min para el nivel 5$/)).toBeDefined();
    expect(screen.getByText('Escuela · 25 min')).toBeDefined();
  });

  it('draws this session’s piece while running, capped by what is left today, and hides it in paper mode', async () => {
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session(), todayMinutes: 238 }) }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro') } }));
    const view = render(<FocusView />);
    expect(await screen.findByRole('img', { name: 'aula diminuta en obra: cimientos' })).toBeDefined();
    expect(screen.getByText('Has llegado al tope de hoy: la pieza ya no crece más hoy.')).toBeDefined();
    view.unmount();

    routes = {};
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro', {}, { paperMode: true }) } }));
    render(<FocusView />);
    expect(await screen.findByRole('timer')).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('hides the progress line for a running session in a locked building', async () => {
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session({ kind: 'lectura' }) }) }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('free', {}, { baseDistrict: 'estudio' }) } }));
    render(<FocusView />);
    expect(await screen.findByText('Construyendo: Biblioteca')).toBeDefined();
    expect(screen.queryByText(/para el nivel/)).toBeNull();
  });

  it('reloads the town after a session finishes', async () => {
    const user = userEvent.setup();
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ open: session() }) }));
    on('GET /api/focus/sessions', () => ({ status: 200, body: history({ todayMinutes: 25 }) }));
    on('GET /api/town', () => ({ status: 200, body: { town: makeTown('pro') } }));
    on('PATCH /api/focus/sessions/s1', () => ({ status: 200, body: { session: session({ status: 'finished', validMinutes: 25 }), serverNow: new Date().toISOString() } }));
    render(<FocusView />);
    await finishNow(user);
    await screen.findByRole('dialog', { name: 'Sesión terminada' });
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === '/api/town')).toHaveLength(2));
  });
});
