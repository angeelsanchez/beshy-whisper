import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import FocusRunning from '@/components/focus/FocusRunning';
import type { FocusSessionView } from '@/lib/focus-sessions';

const NOW = Date.parse('2026-10-21T10:00:00Z');

function session(activeMinutes: number, overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, startedAt: new Date(NOW - activeMinutes * 60_000).toISOString(),
    pausedMs: 0, pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

function renderRunning(s: FocusSessionView): void {
  render(
    <FocusRunning session={s} paperMode nowMs={NOW} busy={false} remainingTodayMinutes={240}
      onPause={vi.fn()} onResume={vi.fn()} onFinish={vi.fn()} onAbandon={vi.fn()} />,
  );
}

describe('FocusRunning at the planned end', () => {
  it('shows the completed state without closing the session', () => {
    renderRunning(session(26));
    expect(screen.getByText('Completada — ciérrala cuando quieras.')).toBeInTheDocument();
    expect(screen.getByRole('timer').textContent).toBe('00:00');
    expect(screen.getByRole('button', { name: 'Cerrar sesión completada' })).toBeInTheDocument();
  });

  it('offers the sound toggle for timed sessions only (wake lock is unsupported in jsdom)', () => {
    renderRunning(session(5));
    expect(screen.getByRole('checkbox', { name: 'Sonido al terminar' })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Mantener la pantalla encendida' })).toBeNull();
  });

  it('shows no end options for a free session without wake lock support', () => {
    renderRunning(session(5, { plannedMinutes: null }));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
