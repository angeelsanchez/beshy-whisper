'use client';

import { useSyncExternalStore } from 'react';
import { isTwa, subscribeToTwa } from '@/lib/twa';

const getServerSnapshot = (): boolean => false;

/** `true` dentro de la TWA de Android (nunca en el servidor ni en la primera hidratación). */
export function useIsTwa(): boolean {
  return useSyncExternalStore(subscribeToTwa, isTwa, getServerSnapshot);
}
