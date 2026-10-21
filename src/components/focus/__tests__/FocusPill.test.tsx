import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const state = vi.hoisted(() => ({
  pathname: '/feed',
  shared: null as null | { focus: { open: unknown; nowMs: number }; visibleViews: number },
}));

vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }));
vi.mock('@/components/focus/FocusSessionContext', () => ({ useSharedFocusSession: () => state.shared }));

import FocusPill, { FOCUS_BAR_HEIGHT, FOCUS_BAR_HEIGHT_VAR } from '../FocusPill';

const NOW = Date.parse('2026-10-21T10:00:00Z');

function open(overrides: Record<string, unknown> = {}) {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, status: 'running',
    startedAt: new Date(NOW - 5 * 60_000).toISOString(), pausedMs: 0, pausedAt: null, endedAt: null,
    validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

describe('FocusPill (barra de estado del foco)', () => {
  beforeEach(() => {
    state.pathname = '/feed';
    state.shared = null;
    document.documentElement.style.removeProperty(FOCUS_BAR_HEIGHT_VAR);
  });

  it('shows the building, phase and remaining time with a Ver link to /focus', () => {
    state.shared = { focus: { open: open(), nowMs: NOW }, visibleViews: 0 };
    render(<FocusPill />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/focus');
    expect(link.textContent).toBe('Biblioteca · muros · 20:00Ver');
    expect(link.getAttribute('aria-label')).toBe('Sesión de foco en marcha: Biblioteca, muros. Ver foco');
  });

  it('is an in-flow bar: leaves a spacer and publishes its height for fixed headers', () => {
    state.shared = { focus: { open: open(), nowMs: NOW }, visibleViews: 0 };
    const { unmount } = render(<FocusPill />);
    const spacer = screen.getByTestId('focus-bar-spacer');
    expect(spacer.className).toContain('h-9');
    expect(spacer.getAttribute('aria-hidden')).toBe('true');
    const bar = screen.getByRole('link').parentElement;
    expect(bar?.className).toContain('bg-ink');
    expect(bar?.className).toContain('lg:left-20');
    expect(document.documentElement.style.getPropertyValue(FOCUS_BAR_HEIGHT_VAR)).toBe(FOCUS_BAR_HEIGHT);
    unmount();
    expect(document.documentElement.style.getPropertyValue(FOCUS_BAR_HEIGHT_VAR)).toBe('');
  });

  it('names the building phase as the session grows', () => {
    state.shared = { focus: { open: open({ plannedMinutes: null, startedAt: new Date(NOW - 30 * 60_000).toISOString() }), nowMs: NOW }, visibleViews: 0 };
    render(<FocusPill />);
    expect(screen.getByRole('link').textContent).toContain('Biblioteca · detalles · 30:00');
  });

  it('says when the session is paused', () => {
    state.shared = { focus: { open: open({ status: 'paused', pausedAt: new Date(NOW).toISOString() }), nowMs: NOW }, visibleViews: 0 };
    render(<FocusPill />);
    expect(screen.getByRole('link').textContent).toContain('Biblioteca · en pausa · 20:00');
  });

  it('reads "<Edificio> · completada" once the planned time is reached', () => {
    state.shared = { focus: { open: open({ startedAt: new Date(NOW - 26 * 60_000).toISOString() }), nowMs: NOW }, visibleViews: 0 };
    render(<FocusPill />);
    const link = screen.getByRole('link');
    expect(link.textContent).toBe('Biblioteca · completadaVer');
    expect(link.getAttribute('aria-label')).toBe('Sesión de foco completada: Biblioteca. Ver foco');
  });

  it('keeps saying paused for a completed session that was paused', () => {
    state.shared = {
      focus: { open: open({ status: 'paused', startedAt: new Date(NOW - 30 * 60_000).toISOString(), pausedAt: new Date(NOW).toISOString() }), nowMs: NOW },
      visibleViews: 0,
    };
    render(<FocusPill />);
    expect(screen.getByRole('link').textContent).toBe('Biblioteca · en pausa · 00:00Ver');
  });

  it('hides without a session, on /focus, or while a focus view is on screen', () => {
    const { container, rerender } = render(<FocusPill />);
    expect(container.firstChild).toBeNull();
    state.shared = { focus: { open: open(), nowMs: NOW }, visibleViews: 1 };
    rerender(<FocusPill />);
    expect(container.firstChild).toBeNull();
    state.shared = { focus: { open: open(), nowMs: NOW }, visibleViews: 0 };
    state.pathname = '/focus';
    rerender(<FocusPill />);
    expect(container.firstChild).toBeNull();
    expect(document.documentElement.style.getPropertyValue(FOCUS_BAR_HEIGHT_VAR)).toBe('');
  });
});
