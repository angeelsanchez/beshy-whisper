'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Pause, Timer } from 'lucide-react';
import { useSharedFocusSession } from '@/components/focus/FocusSessionContext';
import { focusClock, focusKindLabel, formatClock } from '@/components/focus/focus-ui';

const FOCUS_PATH = '/focus';

/** Indicador discreto de la sesión de foco en marcha, visible al navegar por la app. */
export default function FocusPill(): React.ReactElement | null {
  const shared = useSharedFocusSession();
  const pathname = usePathname();
  const open = shared?.focus.open ?? null;
  if (!shared || !open || shared.visibleViews > 0 || pathname === FOCUS_PATH) return null;

  const paused = open.status === 'paused';
  const clock = focusClock(open, shared.focus.nowMs);
  const time = formatClock(clock.seconds);
  const label = `${focusKindLabel(open.kind)} · ${paused ? 'en pausa' : time}`;

  return (
    <Link
      href={FOCUS_PATH}
      aria-label={`Sesión de foco en marcha: ${label}. Abrir foco`}
      className="fixed left-1/2 top-[calc(env(safe-area-inset-top,0px)+0.5rem)] z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-4 py-1.5 text-meta font-medium tabular-nums text-canvas transition-opacity active:opacity-60 lg:left-auto lg:right-6 lg:top-4 lg:translate-x-0"
    >
      {paused ? (
        <Pause className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Timer className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      )}
      <span>{label}</span>
    </Link>
  );
}
