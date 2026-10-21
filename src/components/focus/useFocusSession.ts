'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FocusHistory, FocusSessionView } from '@/lib/focus-sessions';
import { logger } from '@/lib/logger';
import {
  fetchFocusHistory,
  logHabitMinutes,
  publishPrivateWhisper,
  startFocus,
  updateFocus,
  type StartFocusRequest,
} from '@/components/focus/focus-ui';
import { useFocusEndCue } from '@/components/focus/useFocusEndCue';

const TICK_INTERVAL_MS = 1000;

export type FocusControlAction = 'pause' | 'resume' | 'finish' | 'abandon';

export interface FocusNoteSubmit {
  readonly note: string;
  readonly publish: boolean;
}

export interface UseFocusSessionReturn {
  readonly history: FocusHistory | null;
  readonly open: FocusSessionView | null;
  readonly finished: FocusSessionView | null;
  /** Sesión recién abandonada (para enseñar el andamio que queda). */
  readonly abandoned: FocusSessionView | null;
  readonly loading: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly sheetError: string | null;
  readonly nowMs: number;
  readonly start: (request: StartFocusRequest) => Promise<void>;
  readonly control: (action: FocusControlAction) => Promise<void>;
  readonly saveNote: (data: FocusNoteSubmit) => Promise<void>;
  readonly closeSheet: () => void;
  readonly closeAbandoned: () => void;
}

function serverOffset(serverNow: string): number {
  return new Date(serverNow).getTime() - Date.now();
}

export function useFocusSession(enabled = true): UseFocusSessionReturn {
  const [history, setHistory] = useState<FocusHistory | null>(null);
  const [open, setOpen] = useState<FocusSessionView | null>(null);
  const [finished, setFinished] = useState<FocusSessionView | null>(null);
  const [abandoned, setAbandoned] = useState<FocusSessionView | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [tick, setTick] = useState(() => Date.now());

  const refresh = useCallback(async (): Promise<void> => {
    const res = await fetchFocusHistory();
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error);
      return;
    }
    setHistory(res.data);
    setOpen(res.data.open);
    setOffsetMs(serverOffset(res.data.serverNow));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    function onVisible(): void {
      if (document.visibilityState !== 'visible') return;
      // Al volver de segundo plano se pinta ya el estado actual (p. ej. completada), sin esperar al siguiente tick.
      setTick(Date.now());
      void refresh();
    }
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh, enabled]);

  const running = open?.status === 'running';
  useEffect(() => {
    setTick(Date.now());
    if (!running) return;
    const id = setInterval(() => setTick(Date.now()), TICK_INTERVAL_MS);
    return () => clearInterval(id);
  }, [running]);

  const start = useCallback(async (request: StartFocusRequest): Promise<void> => {
    setBusy(true);
    const res = await startFocus(request);
    setBusy(false);
    if (res.ok && res.data) {
      setOpen(res.data.session);
      setOffsetMs(serverOffset(res.data.serverNow));
      setError(null);
      return;
    }
    setError(res.error);
    if (res.status === 409) await refresh();
  }, [refresh]);

  const control = useCallback(async (action: FocusControlAction): Promise<void> => {
    if (!open) return;
    setBusy(true);
    const res = await updateFocus(open.id, { action });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error);
      await refresh();
      return;
    }
    setError(null);
    const session = res.data.session;
    setOffsetMs(serverOffset(res.data.serverNow));
    if (session.status === 'running' || session.status === 'paused') {
      setOpen(session);
      return;
    }
    setOpen(null);
    if (session.status === 'abandoned') setAbandoned(session);
    if (session.status === 'finished') {
      setSheetError(null);
      setFinished(session);
      if (session.habitId && !(await logHabitMinutes(session.habitId, session.validMinutes))) {
        logger.warn('Could not log focus minutes to habit', { habitId: session.habitId });
      }
    }
    await refresh();
  }, [open, refresh]);

  const saveNote = useCallback(async ({ note, publish }: FocusNoteSubmit): Promise<void> => {
    if (!finished) return;
    setBusy(true);
    const saved = await updateFocus(finished.id, { action: 'note', note });
    const published = saved.ok && publish ? await publishPrivateWhisper(note, new Date()) : null;
    setBusy(false);
    if (!saved.ok) {
      setSheetError(saved.error);
      return;
    }
    if (published && !published.ok) {
      setSheetError(`Nota guardada, pero no se publicó el whisper: ${published.error ?? 'error'}`);
      return;
    }
    setFinished(null);
  }, [finished]);

  const closeSheet = useCallback((): void => {
    setFinished(null);
    setSheetError(null);
  }, []);

  const closeAbandoned = useCallback((): void => setAbandoned(null), []);
  const nowMs = tick + offsetMs;
  useFocusEndCue(open, nowMs);

  return {
    history,
    open,
    finished,
    abandoned,
    loading,
    busy,
    error,
    sheetError,
    nowMs,
    start,
    control,
    saveNote,
    closeSheet,
    closeAbandoned,
  };
}
