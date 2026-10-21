import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WhisperSlotDone from '@/components/WhisperSlotDone';

describe('WhisperSlotDone', () => {
  it('says what happened and when the next slot opens, with a way to Hoy', () => {
    render(<WhisperSlotDone slot="DIA" hour={11} />);
    expect(screen.getByText('Ya escribiste tu whisper de la mañana.')).toBeInTheDocument();
    expect(screen.getByText('Vuelve por la noche (desde las 18:00).')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Hoy' })).toHaveAttribute('href', '/habits');
    expect(screen.queryByRole('button', { name: 'Reflexión semanal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('offers the weekly reflection when given and shows a fresh confirmation', async () => {
    const onOpenWeekly = vi.fn();
    render(<WhisperSlotDone slot="NOCHE" hour={23} confirmation="Guardado." onOpenWeekly={onOpenWeekly} />);
    expect(screen.getByRole('status')).toHaveTextContent('Guardado.');
    await userEvent.click(screen.getByRole('button', { name: 'Reflexión semanal' }));
    expect(onOpenWeekly).toHaveBeenCalledTimes(1);
  });
});
