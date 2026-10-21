import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockTheme = vi.hoisted(() => ({ value: { theme: 'auto', actualTheme: 'day', setTheme: vi.fn() } }));
vi.mock('@/context/ThemeContext', () => ({ useTheme: () => mockTheme.value }));

import ThemePreferencePanel from '../ThemePreferencePanel';

beforeEach(() => {
  mockTheme.value = { theme: 'auto', actualTheme: 'day', setTheme: vi.fn() };
});

describe('ThemePreferencePanel', () => {
  it('shows the three choices with automatic selected and explains the clock', () => {
    render(<ThemePreferencePanel />);
    expect(screen.getByRole('radiogroup', { name: 'Tema' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Día' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Noche' })).not.toBeChecked();
    expect(screen.getByText('Cambia según la hora. Ahora: día.')).toBeInTheDocument();
  });

  it('mentions night in automatic mode after sunset', () => {
    mockTheme.value = { theme: 'auto', actualTheme: 'night', setTheme: vi.fn() };
    render(<ThemePreferencePanel />);
    expect(screen.getByText('Cambia según la hora. Ahora: noche.')).toBeInTheDocument();
  });

  it('applies the clicked choice', async () => {
    render(<ThemePreferencePanel />);
    await userEvent.click(screen.getByRole('radio', { name: 'Noche' }));
    expect(mockTheme.value.setTheme).toHaveBeenCalledWith('night');
    await userEvent.click(screen.getByRole('radio', { name: 'Día' }));
    expect(mockTheme.value.setTheme).toHaveBeenLastCalledWith('day');
  });

  it('marks a manual choice and says it stays fixed', () => {
    mockTheme.value = { theme: 'night', actualTheme: 'night', setTheme: vi.fn() };
    render(<ThemePreferencePanel />);
    expect(screen.getByRole('radio', { name: 'Noche' })).toBeChecked();
    expect(screen.getByText('Se mantiene fijo hasta que lo cambies.')).toBeInTheDocument();
  });
});
