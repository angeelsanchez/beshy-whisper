'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Pause, Timer } from 'lucide-react';
import { useSharedFocusSession } from '@/components/focus/FocusSessionContext';
import { focusClock, focusKindLabel, formatClock, viewActiveMs } from '@/components/focus/focus-ui';
import { liveGrowth, liveMinutes } from '@/lib/town-pieces';

const FOCUS_PATH = '/focus';
/**
 * Alto de la barra (h-9). Se publica como `--focus-bar-h` en <html> mientras se ve, para que las
 * cabeceras fijas (la del feed) se coloquen debajo en vez de quedar tapadas.
 */
export const FOCUS_BAR_HEIGHT = '2.25rem';
export const FOCUS_BAR_HEIGHT_VAR = '--focus-bar-h';

/**
 * Barra de estado de la sesión de foco en marcha, visible al navegar por la app. Va en el flujo
 * (deja su hueco arriba del contenido) para no tapar títulos: la barra es fija y el hueco empuja
 * el contenido hacia abajo.
 */
export default function FocusPill(): React.ReactElement | null {
  const shared = useSharedFocusSession();
  const pathname = usePathname();
  const open = shared?.focus.open ?? null;
  const visible = Boolean(shared && open && shared.visibleViews === 0 && pathname !== FOCUS_PATH);

  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.style.setProperty(FOCUS_BAR_HEIGHT_VAR, FOCUS_BAR_HEIGHT);
    return () => {
      root.style.removeProperty(FOCUS_BAR_HEIGHT_VAR);
    };
  }, [visible]);

  if (!visible || !shared || !open) return null;

  const paused = open.status === 'paused';
  const clock = focusClock(open, shared.focus.nowMs);
  const phase = liveGrowth(liveMinutes({ activeMs: viewActiveMs(open, shared.focus.nowMs), plannedMinutes: open.plannedMinutes, remainingTodayMinutes: null }));
  const building = focusKindLabel(open.kind);
  const completed = clock.done && !paused;
  const state = paused ? 'en pausa' : phase.phaseName.toLowerCase();
  const text = completed ? `${building} · completada` : `${building} · ${state} · ${formatClock(clock.seconds)}`;
  const ariaLabel = completed ? `Sesión de foco completada: ${building}. Ver foco` : `Sesión de foco en marcha: ${building}, ${state}. Ver foco`;
  const Icon = paused ? Pause : Timer;

  return (
    <>
      <div aria-hidden="true" className="h-9" data-testid="focus-bar-spacer" />
      <div className="fixed inset-x-0 top-0 z-40 bg-ink pt-[env(safe-area-inset-top,0px)] text-canvas lg:left-20">
        <Link
          href={FOCUS_PATH}
          aria-label={ariaLabel}
          className="flex h-9 items-center gap-2 px-4 text-meta font-medium tabular-nums transition-opacity active:opacity-60"
        >
          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{text}</span>
          <span className="shrink-0 underline underline-offset-4">Ver</span>
        </Link>
      </div>
    </>
  );
}
