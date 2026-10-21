import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FocusAbandonedSheet from '@/components/focus/FocusAbandonedSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';

const START = Date.parse('2026-10-21T09:00:00Z');
const MIN = 60_000;

function abandoned(minutes: number, overrides: Partial<FocusSessionView> = {}): FocusSessionView {
  return {
    id: 's1', kind: 'trabajo', plannedMinutes: 25, startedAt: new Date(START).toISOString(), pausedMs: MIN,
    pausedAt: null, status: 'abandoned', endedAt: new Date(START + (minutes + 1) * MIN).toISOString(), validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

describe('FocusAbandonedSheet', () => {
  it('shows the scaffold of the size reached: nothing is lost', async () => {
    const onClose = vi.fn();
    const { container } = render(<FocusAbandonedSheet session={abandoned(12)} paperMode={false} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Obra en andamio' })).toBeDefined();
    expect(screen.getByText('Queda un andamio de 12 min; nada se pierde.')).toBeDefined();
    expect(screen.getByRole('img', { name: 'Andamio de caseta de herramientas diminuta' })).toBeDefined();
    expect(container.ownerDocument.querySelector('[data-piece-size]')?.getAttribute('data-piece-phase')).toBe('2');
    await userEvent.click(screen.getByRole('button', { name: 'Vale' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('caps the scaffold at the planned time', () => {
    render(<FocusAbandonedSheet session={abandoned(40, { kind: 'lectura' })} paperMode={false} onClose={vi.fn()} />);
    expect(screen.getByText('Queda un andamio de 25 min; nada se pierde.')).toBeDefined();
    expect(screen.getByRole('img', { name: 'Andamio de casa de lectura mediana' })).toBeDefined();
  });

  it('says there is no scaffold under a minute, and only text in paper mode', () => {
    const { unmount } = render(<FocusAbandonedSheet session={abandoned(0)} paperMode={false} onClose={vi.fn()} />);
    expect(screen.getByText('Menos de un minuto: no queda andamio. No pasa nada.')).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
    unmount();
    render(<FocusAbandonedSheet session={abandoned(12)} paperMode onClose={vi.fn()} />);
    expect(screen.getByText('Sesión abandonada: no suma, y no se pierde nada.')).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
