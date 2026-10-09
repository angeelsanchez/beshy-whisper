import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HabitTabs from '../HabitTabs';

const options = [
  { value: 'a', label: 'Uno' },
  { value: 'b', label: 'Dos' },
] as const;

describe('HabitTabs', () => {
  it('renders tabs with the active one marked and underlined', () => {
    render(<HabitTabs options={options} value="a" onChange={vi.fn()} ariaLabel="Demo" />);
    expect(screen.getByRole('tablist', { name: 'Demo' })).toBeDefined();
    const active = screen.getByRole('tab', { name: 'Uno' });
    expect(active.getAttribute('aria-selected')).toBe('true');
    expect(active.className).toContain('border-ink');
    expect(active.className).toContain('text-ink');
    expect(screen.getByRole('tab', { name: 'Dos' }).className).toContain('text-ink/70');
  });

  it('uses aria-pressed buttons in group mode', () => {
    render(<HabitTabs options={options} value="b" onChange={vi.fn()} ariaLabel="Demo" role="group" />);
    expect(screen.getByRole('button', { name: 'Dos' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Uno' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('calls onChange with the option value', async () => {
    const onChange = vi.fn();
    render(<HabitTabs options={options} value="a" onChange={onChange} ariaLabel="Demo" />);
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Dos' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
