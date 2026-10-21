'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { logger } from '@/lib/logger';
import { readWakeLockPreference, writeWakeLockPreference } from '@/components/focus/focus-cues';

export interface WakeLockControl {
  readonly supported: boolean;
  readonly enabled: boolean;
  readonly setEnabled: (value: boolean) => void;
}

export function isWakeLockSupported(): boolean {
  const nav = globalThis.navigator as (Navigator & { readonly wakeLock?: WakeLock }) | undefined;
  return typeof nav?.wakeLock?.request === 'function';
}

/**
 * "Mantener la pantalla encendida" (Screen Wake Lock API) mientras `active`. El
 * navegador suelta el bloqueo al ocultar la página, así que se vuelve a pedir al
 * volver a verla; se suelta al desactivarlo, al dejar de estar activo o al desmontar.
 */
export function useWakeLock(active: boolean): WakeLockControl {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabledState] = useState(false);
  const sentinel = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    setSupported(isWakeLockSupported());
    setEnabledState(readWakeLockPreference());
  }, []);

  useEffect(() => {
    if (!supported || !enabled || !active) return;
    let cancelled = false;
    let requesting = false;

    async function acquire(): Promise<void> {
      if (document.visibilityState !== 'visible' || sentinel.current || requesting) return;
      requesting = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void lock.release().catch(() => undefined);
          return;
        }
        sentinel.current = lock;
        lock.addEventListener('release', () => {
          if (sentinel.current === lock) sentinel.current = null;
        });
      } catch (error) {
        logger.warn('Screen wake lock request failed', { detail: error instanceof Error ? error.message : String(error) });
      } finally {
        requesting = false;
      }
    }

    function onVisibilityChange(): void {
      if (document.visibilityState === 'visible') void acquire();
    }

    void acquire();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      const lock = sentinel.current;
      sentinel.current = null;
      if (lock) void lock.release().catch(() => undefined);
    };
  }, [supported, enabled, active]);

  const setEnabled = useCallback((value: boolean): void => {
    writeWakeLockPreference(value);
    setEnabledState(value);
  }, []);

  return { supported, enabled, setEnabled };
}
