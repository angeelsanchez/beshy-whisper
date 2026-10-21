import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import FocusFinishSheet from '@/components/focus/FocusFinishSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';
import type { TownGrowth } from '@/lib/town';

const session: FocusSessionView = {
  id: '770e8400-e29b-41d4-a716-446655440002', kind: 'lectura', plannedMinutes: 25, startedAt: '2026-10-21T09:00:00Z', pausedMs: 0,
  pausedAt: null, status: 'finished', endedAt: '2026-10-21T09:25:00Z', validMinutes: 25, note: null, habitId: null,
};
const fetchMock = vi.fn();

function growth(overrides: Partial<TownGrowth> = {}): TownGrowth {
  return {
    visible: true, buildingId: 'biblioteca', name: 'Biblioteca', minutes: 25, levelBefore: 0, levelAfter: 0,
    leveledUp: false, levelName: 'Solar', lock: null, ...overrides,
  };
}

function respond(status: number, body: unknown): void {
  fetchMock.mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) });
}

function renderSheet(overrides: Partial<FocusSessionView> = {}, capReached = false) {
  return render(
    <FocusFinishSheet session={{ ...session, ...overrides }} capReached={capReached} busy={false} error={null} onSubmit={vi.fn()} onClose={vi.fn()} />,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('FocusFinishSheet', () => {
  it('says which building grew, links to the town and labels the plaque by building', async () => {
    respond(200, { growth: growth() });
    renderSheet();
    expect(screen.getByRole('dialog', { name: 'Sesión terminada' })).toBeDefined();
    expect(screen.getByText('Tu biblioteca ha crecido: +25 min')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver tu pueblo' }).getAttribute('href')).toBe('/pueblo');
    expect(screen.getByRole('textbox', { name: '¿En qué has trabajado? (quedará como placa en tu biblioteca)' })).toBeDefined();
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/town/growth?sessionId=${session.id}`);
    await screen.findByText('Tu biblioteca ha crecido: +25 min');
    expect(screen.queryByText(/Ha llegado al nivel/)).toBeNull();
  });

  it('adds a level-up line when the session crosses a threshold', async () => {
    respond(200, { growth: growth({ levelBefore: 1, levelAfter: 2, leveledUp: true, levelName: 'Biblioteca' }) });
    renderSheet();
    expect(await screen.findByText('Ha llegado al nivel 2: biblioteca.')).toBeDefined();
  });

  it('explains time saved in a district the plan does not show', async () => {
    respond(200, { growth: growth({ lock: 'plus' }) });
    renderSheet();
    expect(await screen.findByText('Este tiempo queda guardado en tu biblioteca. Con Plus se ve en tu pueblo.')).toBeDefined();
  });

  it('in paper mode only states the time, without the town', async () => {
    respond(200, { growth: growth({ visible: false }) });
    renderSheet();
    expect(await screen.findByText('25 min de foco.')).toBeDefined();
    expect(screen.queryByText(/ha crecido/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ver tu pueblo' })).toBeNull();
  });

  it('still names the building when the town cannot be asked', async () => {
    respond(500, { error: 'Error interno' });
    renderSheet({ kind: 'trabajo' });
    expect(await screen.findByText('Tu taller ha crecido: +25 min')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver tu pueblo' })).toBeDefined();
  });

  it('does not ask the town when the session hit the daily cap, and offers no plaque', () => {
    renderSheet({ validMinutes: 0 }, true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Has llegado al tope de hoy: esta sesión no suma.')).toBeDefined();
    expect(screen.queryByText(/ha crecido/)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('under 1 minute says it does not count, without plaque or publish, and closes', async () => {
    const onClose = vi.fn();
    render(<FocusFinishSheet session={{ ...session, validMinutes: 0 }} capReached={false} busy={false} error={null} onSubmit={vi.fn()} onClose={onClose} />);
    expect(screen.getByText('Menos de 1 minuto no suma.')).toBeDefined();
    expect(screen.queryByText(/placa/)).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    const buttons = screen.getAllByRole('button', { name: 'Cerrar' });
    buttons[buttons.length - 1].click();
    expect(onClose).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the finished piece at its final size with what was built', async () => {
    const cases: [number, string, string][] = [
      [12, 'Has construido una casa de lectura diminuta (12 min)', 'XS'],
      [25, 'Has construido una casa de lectura mediana (25 min)', 'M'],
      [95, 'Has construido una casa de lectura enorme (1 h 35 min)', 'XL'],
    ];
    for (const [minutes, sentence, size] of cases) {
      respond(200, { growth: growth({ minutes }) });
      const { unmount } = renderSheet({ validMinutes: minutes });
      expect(screen.getByText(sentence)).toBeDefined();
      const img = await screen.findByRole('img');
      expect(img.querySelector('[data-piece-size]')?.getAttribute('data-piece-size')).toBe(size);
      expect(img.querySelector('[data-piece-size]')?.getAttribute('data-piece-phase')).toBe('4');
      unmount();
    }
  });

  it('waits for the town before drawing (so paper mode never flashes the piece)', async () => {
    respond(200, { growth: growth({ visible: false }) });
    renderSheet();
    expect(screen.queryByRole('img')).toBeNull();
    expect(await screen.findByText('25 min de foco.')).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
