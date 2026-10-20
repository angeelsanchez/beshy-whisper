'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useFocusSession, type UseFocusSessionReturn } from '@/components/focus/useFocusSession';

interface FocusSessionContextValue {
  readonly focus: UseFocusSessionReturn;
  /** Cuántas vistas de foco completas hay montadas: si hay alguna, el indicador flotante sobra. */
  readonly visibleViews: number;
  readonly registerView: () => () => void;
}

const FocusSessionContext = createContext<FocusSessionContextValue | null>(null);

/**
 * Una sola sesión de foco compartida por toda la app: la pestaña Foco, /focus, el indicador
 * flotante y la navegación leen el mismo estado, así que al navegar nunca se "pierde" el contador.
 */
export function FocusSessionProvider({ children }: { readonly children: React.ReactNode }): React.ReactElement {
  const { session } = useAuthSession();
  const focus = useFocusSession(Boolean(session?.user?.id));
  const [visibleViews, setVisibleViews] = useState(0);

  const registerView = useCallback((): (() => void) => {
    setVisibleViews((n) => n + 1);
    return () => setVisibleViews((n) => Math.max(0, n - 1));
  }, []);

  const value = useMemo(() => ({ focus, visibleViews, registerView }), [focus, visibleViews, registerView]);
  return <FocusSessionContext.Provider value={value}>{children}</FocusSessionContext.Provider>;
}

export function useSharedFocusSession(): FocusSessionContextValue | null {
  return useContext(FocusSessionContext);
}

/** Marca que una vista de foco completa está en pantalla mientras el componente esté montado. */
export function useFocusViewPresence(): void {
  const shared = useSharedFocusSession();
  const register = shared?.registerView;
  useEffect(() => (register ? register() : undefined), [register]);
}
