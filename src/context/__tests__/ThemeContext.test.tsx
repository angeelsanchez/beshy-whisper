import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { ThemeProvider, useTheme } from '../ThemeContext';
import { THEME_CHANGED_KEY, THEME_STORAGE_KEY } from '@/lib/theme';

function Probe(): React.ReactElement {
  const { theme, actualTheme, setTheme } = useTheme();
  return (
    <div>
      <p data-testid="state">{`${theme}/${actualTheme}`}</p>
      <button onClick={() => setTheme('night')}>night</button>
      <button onClick={() => setTheme('day')}>day</button>
      <button onClick={() => setTheme('auto')}>auto</button>
    </div>
  );
}

function setClock(hour: number): void {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 0, 15, hour, 30));
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = 'font-x day-theme';
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ThemeProvider', () => {
  it('follows the clock when nothing is stored', () => {
    setClock(22);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state')).toHaveTextContent('auto/night');
    expect(document.documentElement.className).toBe('font-x night-theme');
  });

  it('honours a stored manual choice over the clock', () => {
    setClock(22);
    localStorage.setItem(THEME_STORAGE_KEY, 'day');
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state')).toHaveTextContent('day/day');
    expect(document.documentElement.className).toBe('font-x day-theme');
  });

  it('stores and applies a manual choice, then goes back to automatic', async () => {
    setClock(12);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    await userEvent.click(screen.getByText('night'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('night');
    expect(localStorage.getItem(THEME_CHANGED_KEY)).not.toBeNull();
    expect(screen.getByTestId('state')).toHaveTextContent('night/night');
    expect(document.documentElement.className).toBe('font-x night-theme');
    await userEvent.click(screen.getByText('auto'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('auto');
    expect(screen.getByTestId('state')).toHaveTextContent('auto/day');
    expect(document.documentElement.className).toBe('font-x day-theme');
  });

  it('re-evaluates the clock every minute only in automatic mode', () => {
    setClock(17);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state')).toHaveTextContent('auto/day');
    act(() => {
      vi.setSystemTime(new Date(2026, 0, 15, 18, 1));
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId('state')).toHaveTextContent('auto/night');
    expect(document.documentElement.className).toContain('night-theme');
  });

  it('keeps a manual choice when the clock crosses the boundary', async () => {
    setClock(17);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    await userEvent.click(screen.getByText('day'));
    act(() => {
      vi.setSystemTime(new Date(2026, 0, 15, 19, 0));
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.getByTestId('state')).toHaveTextContent('day/day');
  });

  it('syncs the choice made in another tab', () => {
    setClock(12);
    render(<ThemeProvider><Probe /></ThemeProvider>);
    localStorage.setItem(THEME_STORAGE_KEY, 'night');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_CHANGED_KEY }));
    });
    expect(screen.getByTestId('state')).toHaveTextContent('night/night');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'other' }));
    });
    expect(screen.getByTestId('state')).toHaveTextContent('night/night');
  });

  it('still works when localStorage throws', async () => {
    setClock(12);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state')).toHaveTextContent('auto/day');
    await userEvent.click(screen.getByText('night'));
    expect(screen.getByTestId('state')).toHaveTextContent('night/night');
  });
});

describe('useTheme', () => {
  it('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow('useTheme must be used within a ThemeProvider');
  });
});
