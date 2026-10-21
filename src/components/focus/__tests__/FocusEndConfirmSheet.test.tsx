import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FocusEndConfirmSheet, { focusEndConfirmCopy } from '@/components/focus/FocusEndConfirmSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';

const NOW = Date.parse('2026-10-21T10:00:00Z');

function session(activeMinutes: number, overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, startedAt: new Date(NOW - activeMinutes * 60_000).toISOString(),
    pausedMs: 0, pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

describe('focusEndConfirmCopy', () => {
  it('under 1 minute proposes to keep going', () => {
    expect(focusEndConfirmCopy({ session: session(0.5), nowMs: NOW, remainingTodayMinutes: 240 })).toEqual({
      kind: 'too_short', message: 'Menos de 1 minuto no suma. ¿Seguir?',
    });
  });

  it('says how many minutes will be added to the building', () => {
    expect(focusEndConfirmCopy({ session: session(12.7), nowMs: NOW, remainingTodayMinutes: 240 })).toEqual({
      kind: 'counts', minutes: 12, message: 'Sumarán 12 min a tu biblioteca.',
    });
    expect(focusEndConfirmCopy({ session: session(1, { kind: 'trabajo' }), nowMs: NOW, remainingTodayMinutes: null }).message).toBe(
      'Sumará 1 min a tu taller.',
    );
  });

  it('caps the estimate to what is left of the daily cap', () => {
    expect(focusEndConfirmCopy({ session: session(20), nowMs: NOW, remainingTodayMinutes: 5 }).message).toBe('Sumarán 5 min a tu biblioteca.');
    expect(focusEndConfirmCopy({ session: session(20), nowMs: NOW, remainingTodayMinutes: 0 })).toEqual({
      kind: 'capped', message: 'Ya has llegado al tope de hoy: esta sesión no sumará.',
    });
    expect(focusEndConfirmCopy({ session: session(20), nowMs: NOW, remainingTodayMinutes: -3 }).kind).toBe('capped');
  });

  it('does not count paused time', () => {
    const paused = session(10, { status: 'paused', pausedAt: new Date(NOW - 9.5 * 60_000).toISOString() });
    expect(focusEndConfirmCopy({ session: paused, nowMs: NOW, remainingTodayMinutes: 240 }).kind).toBe('too_short');
  });
});

describe('FocusEndConfirmSheet', () => {
  it('confirms finishing with Terminar as the primary action', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const onContinue = vi.fn();
    render(<FocusEndConfirmSheet session={session(5)} nowMs={NOW} remainingTodayMinutes={240} busy={false} onFinish={onFinish} onContinue={onContinue} />);
    expect(screen.getByRole('dialog', { name: '¿Terminar ahora?' })).toBeDefined();
    expect(screen.getByText('Sumarán 5 min a tu biblioteca.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Terminar' }).className).toContain('bg-ink');
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Seguir' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('under 1 minute offers Seguir (primary) or Cerrar, and the close icon means keep going', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const onContinue = vi.fn();
    render(<FocusEndConfirmSheet session={session(0.2)} nowMs={NOW} remainingTodayMinutes={240} busy={false} onFinish={onFinish} onContinue={onContinue} />);
    expect(screen.getByText('Menos de 1 minuto no suma. ¿Seguir?')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Terminar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Seguir' }).className).toContain('bg-ink');
    const closes = screen.getAllByRole('button', { name: 'Cerrar' });
    expect(closes).toHaveLength(2);
    await user.click(closes[0]);
    expect(onContinue).toHaveBeenCalledTimes(1);
    await user.click(closes[1]);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('disables the actions while busy', () => {
    render(<FocusEndConfirmSheet session={session(5)} nowMs={NOW} remainingTodayMinutes={null} busy onFinish={vi.fn()} onContinue={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Terminar' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Seguir' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
