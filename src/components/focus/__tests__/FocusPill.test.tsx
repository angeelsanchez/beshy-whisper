import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const state = vi.hoisted(() => ({
  pathname: '/feed',
  shared: null as null | { focus: { open: unknown; nowMs: number }; visibleViews: number },
}));

vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }));
vi.mock('@/components/focus/FocusSessionContext', () => ({ useSharedFocusSession: () => state.shared }));

import FocusPill from '../FocusPill';

const NOW = Date.parse('2026-10-21T10:00:00Z');

function open(overrides: Record<string, unknown> = {}) {
  return {
    id: 's1', kind: 'lectura', plannedMinutes: 25, status: 'running',
    startedAt: new Date(NOW - 5 * 60_000).toISOString(), pausedMs: 0, pausedAt: null, endedAt: null,
    validMinutes: 0, note: null, habitId: null, ...overrides,
  };
}

describe('FocusPill', () => {
  beforeEach(() => {
    state.pathname = '/feed';
    state.shared = null;
  });

  it('shows the remaining time of a running session and links to /focus', () => {
    state.shared = { focus: { open: open(), nowMs: NOW }, visibleViews: 0 };
    render(<FocusPill />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/focus');
    expect(link.textContent).toContain('Biblioteca · 20:00');
  });

  it('says when the session is paused', () => {
    state.shared = { focus: { open: open({ status: 'paused', pausedAt: new Date(NOW).toISOString() }), nowMs: NOW }, visibleViews: 0 };
    render(<FocusPill />);
    expect(screen.getByRole('link').textContent).toContain('en pausa');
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
  });
});
