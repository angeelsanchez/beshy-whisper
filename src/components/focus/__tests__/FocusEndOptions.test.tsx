import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const wake = vi.hoisted(() => ({ supported: true, enabled: false, setEnabled: vi.fn(), active: [] as boolean[] }));
vi.mock('@/components/focus/useWakeLock', () => ({
  useWakeLock: (active: boolean) => {
    wake.active.push(active);
    return { supported: wake.supported, enabled: wake.enabled, setEnabled: wake.setEnabled };
  },
}));

import FocusEndOptions from '../FocusEndOptions';
import { FOCUS_END_SOUND_KEY } from '../focus-cues';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  wake.supported = true;
  wake.enabled = false;
  wake.active = [];
});

describe('FocusEndOptions', () => {
  it('offers both toggles for a timed session, sound on by default', () => {
    render(<FocusEndOptions running timed />);
    expect(screen.getByRole('checkbox', { name: 'Mantener la pantalla encendida' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sonido al terminar' })).toBeChecked();
    expect(wake.active).toContain(true);
  });

  it('turns the wake lock on through the hook', async () => {
    render(<FocusEndOptions running timed />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mantener la pantalla encendida' }));
    expect(wake.setEnabled).toHaveBeenCalledWith(true);
  });

  it('stores the sound choice in this browser', async () => {
    render(<FocusEndOptions running timed />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sonido al terminar' }));
    expect(screen.getByRole('checkbox', { name: 'Sonido al terminar' })).not.toBeChecked();
    expect(localStorage.getItem(FOCUS_END_SOUND_KEY)).toBe('off');
  });

  it('hides the wake lock toggle when unsupported and the sound toggle for free sessions', () => {
    wake.supported = false;
    const { container, rerender } = render(<FocusEndOptions running timed />);
    expect(screen.queryByRole('checkbox', { name: 'Mantener la pantalla encendida' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Sonido al terminar' })).toBeInTheDocument();
    rerender(<FocusEndOptions running timed={false} />);
    expect(container.firstChild).toBeNull();
    wake.supported = true;
    rerender(<FocusEndOptions running={false} timed={false} />);
    expect(screen.queryByRole('checkbox', { name: 'Sonido al terminar' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Mantener la pantalla encendida' })).toBeInTheDocument();
    expect(wake.active[wake.active.length - 1]).toBe(false);
  });
});
