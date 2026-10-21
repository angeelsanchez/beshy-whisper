import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }) }));

import HabitWizard from '@/components/habit-wizard';
import { formatDaysLabel } from '@/components/habit-wizard/utils';
import type { InitialHabitData } from '@/components/habit-wizard/types';

const DRAFT: InitialHabitData = {
  name: 'Caminar',
  description: null,
  tracking_type: 'binary',
  target_value: null,
  unit: null,
  frequency_mode: 'specific_days',
  target_days: [0, 6],
  weekly_target: null,
  color: '#4A2E1B',
  icon: null,
  category: null,
  reminder_time: null,
  if_then_cue: 'Después de comer',
  if_then_action: 'Saldré a caminar',
};

function dayChips(): string[] {
  const group = screen.getByText('Días').parentElement as HTMLElement;
  const row = group.querySelector('div') as HTMLElement;
  return within(row).getAllByRole('button').map((button) => button.textContent ?? '');
}

describe('habit wizard', () => {
  it('a restored draft in create mode skips the template step', () => {
    render(<HabitWizard mode="create" initialData={DRAFT} onSubmit={vi.fn()} />);
    expect(screen.getByDisplayValue('Caminar')).toBeInTheDocument();
    expect(screen.queryByText('Nuevo hábito')).not.toBeInTheDocument();
  });

  it('a plain create still starts at the templates', () => {
    render(<HabitWizard mode="create" onSubmit={vi.fn()} />);
    expect(screen.getByText('Nuevo hábito')).toBeInTheDocument();
  });

  it('shows the week Monday first (es-ES) and keeps getDay() indexes', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(<HabitWizard mode="create" initialData={DRAFT} onSubmit={onSubmit} />);

    expect(dayChips()).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);

    // "L" is Monday (1); the stored value is still the JS weekday index.
    const row = (screen.getByText('Días').parentElement as HTMLElement).querySelector('div') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'L' }));
    await user.click(screen.getByRole('button', { name: /Siguiente/ }));
    await user.click(screen.getByRole('button', { name: /Crear hábito/ }));
    expect(onSubmit.mock.calls[0][0].targetDays).toEqual([0, 1, 6]);
  });
});

describe('formatDaysLabel', () => {
  it('lists custom days Monday first', () => {
    expect(formatDaysLabel([0, 1, 3])).toBe('L, X, D');
  });

  it('keeps the presets', () => {
    expect(formatDaysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('Todos los días');
    expect(formatDaysLabel([1, 2, 3, 4, 5])).toBe('Lunes a Viernes');
    expect(formatDaysLabel([0, 6])).toBe('Fines de semana');
  });
});
