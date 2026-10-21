import { DAY_START_HOUR, NIGHT_START_HOUR } from '@/lib/theme';

export type WhisperSlot = 'DIA' | 'NOCHE' | 'SEMANA';

export type WhisperSlotDone = Readonly<Record<WhisperSlot, boolean>>;

export const NO_SLOTS_DONE: WhisperSlotDone = { DIA: false, NOCHE: false, SEMANA: false };

export interface SlotDoneCopy {
  readonly title: string;
  readonly next: string;
}

function formatHour(hour: number): string {
  return `${hour}:00`;
}

/**
 * Texto del estado "ya escrito" de una franja: qué pasó y cuándo se abre la
 * siguiente. `hour` es la hora local actual (de 0 a 23).
 */
export function getSlotDoneCopy(slot: WhisperSlot, hour: number): SlotDoneCopy {
  if (slot === 'SEMANA') {
    return {
      title: 'Ya escribiste tu reflexión semanal.',
      next: 'La próxima se abre el lunes.',
    };
  }
  if (slot === 'DIA') {
    return {
      title: 'Ya escribiste tu whisper de la mañana.',
      next: `Vuelve por la noche (desde las ${formatHour(NIGHT_START_HOUR)}).`,
    };
  }
  const morning = hour < DAY_START_HOUR ? 'por la mañana' : 'mañana por la mañana';
  return {
    title: 'Ya escribiste tu whisper de la noche.',
    next: `Vuelve ${morning} (desde las ${formatHour(DAY_START_HOUR)}).`,
  };
}

/** Franjas ya usadas a partir de los whispers propios de hoy y de esta semana. */
export function getDoneSlots(entries: readonly { readonly franja: string }[]): WhisperSlotDone {
  return {
    DIA: entries.some((entry) => entry.franja === 'DIA'),
    NOCHE: entries.some((entry) => entry.franja === 'NOCHE'),
    SEMANA: entries.some((entry) => entry.franja === 'SEMANA'),
  };
}
