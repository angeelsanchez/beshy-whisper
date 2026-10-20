'use client';

import { useEffect } from 'react';
import { detectAndPersistTwa } from '@/lib/twa';

/** Sin interfaz: recuerda que la sesión viene de la TWA para el resto de la navegación. */
export default function TwaDetector(): null {
  useEffect(() => {
    detectAndPersistTwa();
  }, []);
  return null;
}
