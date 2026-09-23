'use client';

import { useState, useEffect, useCallback } from 'react';
import { DEFAULT_REMINDER_SLOT, isReminderSlot, type ReminderSlot } from '@/lib/reminder-slot';

interface ReminderSlotState {
  readonly slot: ReminderSlot;
  readonly loading: boolean;
  readonly saving: boolean;
  readonly error: string | null;
}

export interface UseReminderSlotResult extends ReminderSlotState {
  readonly changeSlot: (slot: ReminderSlot) => Promise<void>;
}

export function useReminderSlot(): UseReminderSlotResult {
  const [state, setState] = useState<ReminderSlotState>({
    slot: DEFAULT_REMINDER_SLOT,
    loading: true,
    saving: false,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    const load = async (): Promise<void> => {
      try {
        const res = await fetch('/api/user/reminder-slot', { signal: controller.signal });
        if (!res.ok) {
          setState(prev => ({ ...prev, loading: false, error: 'Error al cargar tu franja' }));
          return;
        }
        const data: unknown = await res.json();
        const slot = typeof data === 'object' && data !== null ? (data as { slot?: unknown }).slot : undefined;
        setState(prev => ({ ...prev, loading: false, slot: isReminderSlot(slot) ? slot : DEFAULT_REMINDER_SLOT }));
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setState(prev => ({ ...prev, loading: false, error: 'Error al cargar tu franja' }));
        }
      }
    };

    load();
    return () => controller.abort();
  }, []);

  const changeSlot = useCallback(async (slot: ReminderSlot): Promise<void> => {
    let previous: ReminderSlot = DEFAULT_REMINDER_SLOT;
    setState(prev => {
      previous = prev.slot;
      return { ...prev, slot, saving: true, error: null };
    });

    try {
      const res = await fetch('/api/user/reminder-slot', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot }),
      });
      if (!res.ok) {
        setState(prev => ({ ...prev, slot: previous, saving: false, error: 'No se pudo guardar tu franja' }));
        return;
      }
      setState(prev => ({ ...prev, saving: false }));
    } catch {
      setState(prev => ({ ...prev, slot: previous, saving: false, error: 'No se pudo guardar tu franja' }));
    }
  }, []);

  return { ...state, changeSlot };
}
