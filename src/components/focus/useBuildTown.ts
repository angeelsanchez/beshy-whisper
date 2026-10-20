'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FocusKind } from '@/lib/focus-sessions';
import type { TownView } from '@/lib/town';
import { fetchTown, patchTownSettings } from '@/components/town/town-api';

export interface UseBuildTownReturn {
  /** `null` si el pueblo no se pudo cargar: el selector funciona igual, sin progreso. */
  readonly town: TownView | null;
  readonly loaded: boolean;
  readonly reload: () => Promise<void>;
  /** Fija el barrio de Base. Devuelve el mensaje de error o `null` si ha ido bien. */
  readonly chooseDistrict: (kind: FocusKind) => Promise<string | null>;
}

/** Datos del pueblo que necesita la pantalla de foco: niveles, minutos y límites del plan. */
export function useBuildTown(enabled = true): UseBuildTownReturn {
  const [town, setTown] = useState<TownView | null>(null);
  const [loaded, setLoaded] = useState(!enabled);

  const reload = useCallback(async (): Promise<void> => {
    const res = await fetchTown();
    if (res.ok && res.data) setTown(res.data.town);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  const chooseDistrict = useCallback(async (kind: FocusKind): Promise<string | null> => {
    const res = await patchTownSettings({ baseDistrict: kind });
    if (!res.ok || !res.data) return res.error ?? 'No se pudo elegir el barrio';
    setTown(res.data.town);
    return null;
  }, []);

  return { town, loaded, reload, chooseDistrict };
}
