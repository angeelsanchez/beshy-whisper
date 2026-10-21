import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import FirstStepTimer from '../FirstStepTimer';

const TWO_MINUTES_MS = 120_000;

function renderTimer(props: { disabled?: boolean } = {}) {
  const onStepDone = vi.fn();
  render(<FirstStepTimer onStepDone={onStepDone} {...props} />);
  return { onStepDone };
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('FirstStepTimer', () => {
  it('starts idle with a single calm button', () => {
    renderTimer();
    expect(screen.getByRole('button', { name: 'Empezar 2 min' })).toBeEnabled();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('counts down from 2:00 and can be stopped', () => {
    renderTimer();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    expect(screen.getByRole('timer')).toHaveTextContent('2:00');
    advance(5_000);
    expect(screen.getByRole('timer')).toHaveTextContent('1:55');
    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    expect(screen.getByRole('button', { name: 'Empezar 2 min' })).toBeInTheDocument();
    advance(TWO_MINUTES_MS);
    expect(screen.queryByText('¿Lo has hecho?')).not.toBeInTheDocument();
  });

  it('asks "¿Lo has hecho?" at the end and marks the step on confirmation', () => {
    const { onStepDone } = renderTimer();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    advance(TWO_MINUTES_MS);
    expect(screen.getByRole('status')).toHaveTextContent('¿Lo has hecho?');
    expect(onStepDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, hecho' }));
    expect(onStepDone).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Empezar 2 min' })).toBeInTheDocument();
  });

  it('goes back to idle without marking anything on "Aún no"', () => {
    const { onStepDone } = renderTimer();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    advance(TWO_MINUTES_MS);
    fireEvent.click(screen.getByRole('button', { name: 'Aún no' }));
    expect(onStepDone).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Empezar 2 min' })).toBeInTheDocument();
  });

  it('can be restarted from a fresh 2:00', () => {
    renderTimer();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    advance(TWO_MINUTES_MS);
    fireEvent.click(screen.getByRole('button', { name: 'Aún no' }));
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    expect(screen.getByRole('timer')).toHaveTextContent('2:00');
  });

  it('disables start and confirmation while the step is being saved', () => {
    renderTimer({ disabled: true });
    expect(screen.getByRole('button', { name: 'Empezar 2 min' })).toBeDisabled();
  });

  it('disables the confirmation while saving', () => {
    const onStepDone = vi.fn();
    const { rerender } = render(<FirstStepTimer onStepDone={onStepDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    advance(TWO_MINUTES_MS);
    rerender(<FirstStepTimer onStepDone={onStepDone} disabled />);
    expect(screen.getByRole('button', { name: 'Sí, hecho' })).toBeDisabled();
  });

  it('clears its interval on unmount', () => {
    const { unmount } = render(<FirstStepTimer onStepDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Empezar 2 min' }));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
