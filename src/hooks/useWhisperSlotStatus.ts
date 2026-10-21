'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import { logger } from '@/lib/logger';
import { getWeekBounds } from '@/utils/date-helpers';
import { NO_SLOTS_DONE, getDoneSlots, type WhisperSlot, type WhisperSlotDone } from '@/lib/whisper-slot';

interface UseWhisperSlotStatusOptions {
  /** Solo usuarios con sesión (no invitados): el resto no tiene whispers propios que leer. */
  readonly enabled: boolean;
  /** Franja actual del día: al cambiar (p. ej. a las 18:00) se vuelve a comprobar. */
  readonly franja: WhisperSlot;
}

export interface WhisperSlotStatus {
  readonly loading: boolean;
  readonly done: WhisperSlotDone;
  readonly markDone: (slot: WhisperSlot) => void;
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * ¿Qué franjas (día, noche, semana) ha usado ya el usuario? Se consulta al
 * montar Crear para no ofrecer un formulario que el servidor va a rechazar.
 * Lee por la API (los privados también cuentan). Si la comprobación falla,
 * nada se marca como hecho: el servidor decide al publicar.
 */
export function useWhisperSlotStatus({ enabled, franja }: UseWhisperSlotStatusOptions): WhisperSlotStatus {
  const [loading, setLoading] = useState(enabled);
  const [done, setDone] = useState<WhisperSlotDone>(NO_SLOTS_DONE);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      setDone(NO_SLOTS_DONE);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    const check = async (): Promise<void> => {
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const week = getWeekBounds(now);
      try {
        const [today, thisWeek] = await Promise.all([
          fetchOwnEntries({ fields: 'dates', from: startOfDay, to: endOfDay, signal: controller.signal }),
          fetchOwnEntries({ fields: 'dates', franja: 'SEMANA', from: week.start, to: week.end, limit: 1, signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        setDone(getDoneSlots([...today.entries, ...thisWeek.entries]));
      } catch (error) {
        if (controller.signal.aborted || isAbort(error)) return;
        logger.warn('Could not check used whisper slots', { detail: error instanceof Error ? error.message : String(error) });
        setDone(NO_SLOTS_DONE);
      }
      setLoading(false);
    };

    void check();
    return () => controller.abort();
  }, [enabled, franja]);

  const markDone = useCallback((slot: WhisperSlot) => {
    setDone((prev) => ({ ...prev, [slot]: true }));
  }, []);

  return { loading, done, markDone };
}
