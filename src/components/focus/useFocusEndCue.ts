'use client';

import { useEffect, useState } from 'react';
import type { FocusSessionView } from '@/lib/focus-sessions';
import { focusEndCueDecision, focusEndOverrunMs, type FocusEndCueDecision } from '@/lib/focus-end';
import { viewActiveMs } from '@/components/focus/focus-ui';
import {
  hasCuedSession,
  playFocusChime,
  readEndSoundEnabled,
  rememberCuedSession,
  vibrateFocusEnd,
} from '@/components/focus/focus-cues';

function isPageVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(isPageVisible);
  useEffect(() => {
    function onChange(): void {
      setVisible(isPageVisible());
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}

/**
 * Al llegar el final previsto con la app a la vista: vibración corta y tono suave
 * (si "Sonido al terminar" está activado), una sola vez por sesión. Si se vuelve a
 * la app mucho después, no suena: solo se recuerda como avisada.
 */
export function useFocusEndCue(session: FocusSessionView | null, nowMs: number): void {
  const visible = usePageVisible();
  const sessionId = session?.id ?? null;
  const decision: FocusEndCueDecision = session
    ? focusEndCueDecision({
      status: session.status,
      overrunMs: focusEndOverrunMs(viewActiveMs(session, nowMs), session.plannedMinutes),
      visible,
      alreadyFired: hasCuedSession(session.id),
    })
    : 'none';

  useEffect(() => {
    if (!sessionId || decision === 'none') return;
    rememberCuedSession(sessionId);
    if (decision !== 'play') return;
    vibrateFocusEnd();
    if (readEndSoundEnabled()) playFocusChime();
  }, [sessionId, decision]);
}
