import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HabitCheck from '../HabitCheck';

describe('HabitCheck', () => {
  it('is an unchecked toggle button by default', () => {
    render(<HabitCheck checked={false} onToggle={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Completar hábito' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('reflects the checked state in label and aria-pressed', () => {
    render(<HabitCheck checked onToggle={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Desmarcar hábito' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('draws the mark only when checked', () => {
    const { container, rerender } = render(<HabitCheck checked={false} onToggle={vi.fn()} />);
    const path = (): SVGPathElement => container.querySelector('path') as SVGPathElement;
    expect(path().style.strokeDashoffset).toBe('1');
    rerender(<HabitCheck checked onToggle={vi.fn()} />);
    expect(path().style.strokeDashoffset).toBe('0');
  });

  it('respects reduced motion', () => {
    const { container } = render(<HabitCheck checked onToggle={vi.fn()} />);
    expect(container.querySelector('path')?.getAttribute('class')).toContain('motion-reduce:transition-none');
  });

  it('calls onToggle on click', async () => {
    const onToggle = vi.fn();
    render(<HabitCheck checked={false} onToggle={onToggle} />);
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('does not toggle when disabled', async () => {
    const onToggle = vi.fn();
    render(<HabitCheck checked={false} onToggle={onToggle} disabled />);
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('accepts custom labels', () => {
    render(<HabitCheck checked={false} onToggle={vi.fn()} uncheckedLabel="Incluir" />);
    expect(screen.getByRole('button', { name: 'Incluir' })).toBeDefined();
  });
});
