import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HabitForm from '@/components/HabitForm';

describe('HabitForm day picker', () => {
  it('lists the week Monday first and keeps getDay() indexes', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(<HabitForm isOpen mode="create" onClose={vi.fn()} onSubmit={onSubmit} />);

    const labels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
    const chips = screen.getAllByRole('button').filter((button) => labels.includes(button.textContent ?? ''));
    expect(chips.map((chip) => chip.textContent)).toEqual(labels);

    await user.type(screen.getByPlaceholderText('Ej: Leer 20 minutos'), 'Leer');
    await user.click(chips[6]);
    await user.click(screen.getByRole('button', { name: 'Crear hábito' }));
    expect(onSubmit.mock.calls[0][0].targetDays).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
