import { describe, it, expect } from 'vitest';
import { NO_SLOTS_DONE, getDoneSlots, getSlotDoneCopy } from '@/lib/whisper-slot';

describe('getSlotDoneCopy', () => {
  it('sends the morning writer to the night slot', () => {
    expect(getSlotDoneCopy('DIA', 10)).toEqual({
      title: 'Ya escribiste tu whisper de la mañana.',
      next: 'Vuelve por la noche (desde las 18:00).',
    });
  });

  it('sends the evening writer to tomorrow morning', () => {
    expect(getSlotDoneCopy('NOCHE', 22)).toEqual({
      title: 'Ya escribiste tu whisper de la noche.',
      next: 'Vuelve mañana por la mañana (desde las 6:00).',
    });
  });

  it('after midnight the morning is today, not tomorrow', () => {
    expect(getSlotDoneCopy('NOCHE', 2).next).toBe('Vuelve por la mañana (desde las 6:00).');
  });

  it('points the weekly reflection to next Monday', () => {
    expect(getSlotDoneCopy('SEMANA', 12)).toEqual({
      title: 'Ya escribiste tu reflexión semanal.',
      next: 'La próxima se abre el lunes.',
    });
  });
});

describe('getDoneSlots', () => {
  it('marks nothing without entries', () => {
    expect(getDoneSlots([])).toEqual(NO_SLOTS_DONE);
  });

  it('marks each franja that has an entry', () => {
    expect(getDoneSlots([{ franja: 'NOCHE' }, { franja: 'SEMANA' }])).toEqual({ DIA: false, NOCHE: true, SEMANA: true });
    expect(getDoneSlots([{ franja: 'DIA' }])).toEqual({ DIA: true, NOCHE: false, SEMANA: false });
  });
});
