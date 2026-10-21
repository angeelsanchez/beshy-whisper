import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import FocusPieceGrowth from '@/components/focus/FocusPieceGrowth';
import FocusRunning from '@/components/focus/FocusRunning';
import type { FocusSessionView } from '@/lib/focus-sessions';

const NOW = Date.parse('2026-10-21T10:00:00Z');
const MIN = 60_000;

function session(elapsedMinutes: number, overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, startedAt: new Date(NOW - elapsedMinutes * MIN).toISOString(), pausedMs: 0,
    pausedAt: null, status: 'running', endedAt: null, validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

function drawn(container: HTMLElement): { size: string | null; phase: string | null } {
  const g = container.querySelector('[data-piece-size]');
  return { size: g?.getAttribute('data-piece-size') ?? null, phase: g?.getAttribute('data-piece-phase') ?? null };
}

describe('FocusPieceGrowth', () => {
  it('grows a timed session through its phases up to a complete M piece at 25 min', () => {
    const cases: [number, string, string, string][] = [
      [0, 'XS', '0', 'Cimientos · casa de lectura diminuta'],
      [7, 'XS', '1', 'Muros · casa de lectura diminuta'],
      [12, 'XS', '2', 'Tejado · casa de lectura diminuta'],
      [20, 'S', '3', 'Ventanas y puerta · casa de lectura pequeña'],
      [25, 'M', '4', 'Detalles · casa de lectura mediana'],
      [29, 'M', '4', 'Detalles · casa de lectura mediana'],
    ];
    for (const [minutes, size, phase, line] of cases) {
      const { container, unmount } = render(<FocusPieceGrowth session={session(minutes)} nowMs={NOW} remainingTodayMinutes={null} />);
      expect(drawn(container)).toEqual({ size, phase });
      expect(screen.getByText(line)).toBeDefined();
      expect(screen.queryByText('Si llegas a 25 min: casa de lectura mediana') !== null).toBe(minutes < 25);
      unmount();
    }
  });

  it('keeps growing a free session to L and XL, with the next size as a hint', () => {
    const cases: [number, string, string][] = [
      [30, 'M', 'A los 50 min: casa de lectura grande'],
      [60, 'L', 'A los 1 h 30 min: casa de lectura enorme'],
      [95, 'XL', 'Ya es una casa de lectura enorme'],
    ];
    for (const [minutes, size, hint] of cases) {
      const { container, unmount } = render(<FocusPieceGrowth session={session(minutes, { plannedMinutes: null })} nowMs={NOW} remainingTodayMinutes={null} />);
      expect(drawn(container)).toEqual({ size, phase: '4' });
      expect(screen.getByText(hint)).toBeDefined();
      unmount();
    }
  });

  it('stops growing at the daily cap and says so calmly', () => {
    const { container } = render(<FocusPieceGrowth session={session(40, { plannedMinutes: null, kind: 'estudio' })} nowMs={NOW} remainingTodayMinutes={10} />);
    expect(drawn(container)).toEqual({ size: 'XS', phase: '2' });
    expect(screen.getByText('Has llegado al tope de hoy: la pieza ya no crece más hoy.')).toBeDefined();
    expect(screen.getByRole('img', { name: 'aula diminuta en obra: tejado' })).toBeDefined();
  });

  it('is part of the running screen except in paper mode', () => {
    const props = { session: session(12), nowMs: NOW, busy: false, onPause: () => {}, onResume: () => {}, onFinish: () => {}, onAbandon: () => {} };
    const { unmount } = render(<FocusRunning {...props} />);
    expect(screen.getByRole('img', { name: /casa de lectura diminuta en obra/ })).toBeDefined();
    unmount();
    render(<FocusRunning {...props} paperMode />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('timer')).toBeDefined();
  });
});
