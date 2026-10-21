import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FocusRunning from '@/components/focus/FocusRunning';
import type { FocusSessionView } from '@/lib/focus-sessions';

const NOW = Date.parse('2026-10-21T10:00:00Z');

function session(activeMinutes: number, overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, startedAt: new Date(NOW - activeMinutes * 60_000).toISOString(),
    pausedMs: 0, pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

function setup(s: FocusSessionView) {
  const handlers = { onPause: vi.fn(), onResume: vi.fn(), onFinish: vi.fn(), onAbandon: vi.fn() };
  render(<FocusRunning session={s} paperMode nowMs={NOW} busy={false} remainingTodayMinutes={240} {...handlers} />);
  return handlers;
}

describe('FocusRunning', () => {
  it('makes Pausar the primary action and Terminar secondary while running', async () => {
    const user = userEvent.setup();
    const h = setup(session(5));
    expect(screen.getByRole('button', { name: 'Pausar' }).className).toContain('bg-ink');
    expect(screen.getByRole('button', { name: 'Terminar' }).className).not.toContain('bg-ink');
    await user.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(h.onPause).toHaveBeenCalled();
  });

  it('asks before finishing early, and Seguir keeps the session going', async () => {
    const user = userEvent.setup();
    const h = setup(session(5));
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    const dialog = screen.getByRole('dialog', { name: '¿Terminar ahora?' });
    expect(dialog.textContent).toContain('Sumarán 5 min a tu biblioteca.');
    expect(h.onFinish).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Seguir' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(h.onResume).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Terminar' }));
    expect(h.onFinish).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('under 1 minute proposes Seguir, which resumes a paused session', async () => {
    const user = userEvent.setup();
    const h = setup(session(0.5, { status: 'paused', pausedAt: new Date(NOW).toISOString() }));
    expect(screen.getByRole('button', { name: 'Reanudar' }).className).toContain('bg-ink');
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Menos de 1 minuto no suma. ¿Seguir?');
    await user.click(within(dialog).getByRole('button', { name: 'Seguir' }));
    expect(h.onResume).toHaveBeenCalledTimes(1);
    expect(h.onFinish).not.toHaveBeenCalled();
  });

  it('under 1 minute Cerrar ends the session', async () => {
    const user = userEvent.setup();
    const h = setup(session(0.5));
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    const closes = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Cerrar' });
    await user.click(closes[closes.length - 1]);
    expect(h.onFinish).toHaveBeenCalledTimes(1);
  });

  it('once the planned time is reached, closes the session in one tap without confirmation', async () => {
    const user = userEvent.setup();
    const h = setup(session(26));
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Terminar' })).toBeNull();
    const close = screen.getByRole('button', { name: 'Cerrar sesión completada' });
    expect(close.className).toContain('bg-ink');
    await user.click(close);
    expect(h.onFinish).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
