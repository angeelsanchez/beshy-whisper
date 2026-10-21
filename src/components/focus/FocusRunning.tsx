'use client';

import { useState } from 'react';
import type { FocusSessionView } from '@/lib/focus-sessions';
import { buildProgressLine, estimateMinutes, runningHeader } from '@/lib/build-targets';
import { focusClock, formatClock, viewActiveMs } from '@/components/focus/focus-ui';
import FocusPieceGrowth from '@/components/focus/FocusPieceGrowth';
import FocusEndOptions from '@/components/focus/FocusEndOptions';
import FocusEndConfirmSheet from '@/components/focus/FocusEndConfirmSheet';

const PRIMARY_BUTTON =
  'rounded-full bg-ink px-6 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:opacity-40';
const SECONDARY_BUTTON =
  'rounded-full border border-ink px-6 py-3 text-base text-ink transition-opacity duration-150 active:opacity-60 disabled:opacity-40';

/** Minutos ya guardados en el edificio de la sesión y tope de nivel del plan (del pueblo). */
export interface FocusBuildProgress {
  readonly minutes: number;
  readonly levelCap: number;
}

interface FocusRunningProps {
  readonly session: FocusSessionView;
  readonly build?: FocusBuildProgress | null;
  /** Modo papel: el pueblo está oculto, así que tampoco se dibuja la pieza. */
  readonly paperMode?: boolean;
  /** Minutos que quedan del tope diario, si se saben. */
  readonly remainingTodayMinutes?: number | null;
  readonly nowMs: number;
  readonly busy: boolean;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onFinish: () => void;
  readonly onAbandon: () => void;
}

function statusLine(session: FocusSessionView, done: boolean): string {
  if (session.status === 'paused') return 'En pausa';
  if (done) return 'Completada — ciérrala cuando quieras.';
  return session.plannedMinutes === null ? 'Sesión libre' : `${session.plannedMinutes} min`;
}

export default function FocusRunning({
  session,
  build = null,
  paperMode = false,
  remainingTodayMinutes = null,
  nowMs,
  busy,
  onPause,
  onResume,
  onFinish,
  onAbandon,
}: FocusRunningProps): React.ReactElement {
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const clock = focusClock(session, nowMs);
  const paused = session.status === 'paused';
  const progressLine = build
    ? buildProgressLine({ minutes: estimateMinutes(build.minutes, viewActiveMs(session, nowMs)), levelCap: build.levelCap })
    : null;

  return (
    <section aria-label="Sesión de foco en curso" className="space-y-6 rounded-xl bg-field px-4 py-8 text-center">
      <div className="space-y-1">
        <p className="text-base font-medium text-ink">{runningHeader(session.kind)}</p>
        {progressLine && <p className="text-meta tabular-nums text-ink/60">{progressLine}</p>}
        <p className="text-meta text-ink/70">{statusLine(session, clock.done)}</p>
      </div>

      {!paperMode && <FocusPieceGrowth session={session} nowMs={nowMs} remainingTodayMinutes={remainingTodayMinutes} />}

      <p
        role="timer"
        aria-label={session.plannedMinutes === null ? 'Tiempo transcurrido' : 'Tiempo restante'}
        className={`font-sans text-[64px] font-semibold leading-none tracking-tight tabular-nums sm:text-[80px] ${paused ? 'text-ink/60' : 'text-ink'}`}
      >
        {formatClock(clock.seconds)}
      </p>

      {clock.progress !== null && (
        <div
          role="progressbar"
          aria-label="Progreso de la sesión"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clock.progress)}
          className="mx-auto h-px w-full max-w-xs bg-ink/10"
        >
          <div className="h-px bg-ink" style={{ width: `${clock.progress}%` }} />
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        {clock.done ? (
          <button type="button" disabled={busy} onClick={onFinish} className={PRIMARY_BUTTON}>
            Cerrar sesión completada
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={paused ? onResume : onPause} className={PRIMARY_BUTTON}>
              {paused ? 'Reanudar' : 'Pausar'}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirmEnd(true)} className={SECONDARY_BUTTON}>
              Terminar
            </button>
          </>
        )}
      </div>

      {confirmEnd && !clock.done && (
        <FocusEndConfirmSheet
          session={session}
          nowMs={nowMs}
          remainingTodayMinutes={remainingTodayMinutes}
          busy={busy}
          onContinue={() => {
            setConfirmEnd(false);
            if (paused) onResume();
          }}
          onFinish={() => {
            setConfirmEnd(false);
            onFinish();
          }}
        />
      )}

      {confirmAbandon ? (
        <div className="flex items-center justify-center gap-4 text-sm">
          <span className="text-ink/70">¿Abandonar? No sumará; quedará en andamio.</span>
          <button type="button" disabled={busy} onClick={onAbandon} className="font-medium text-ink underline underline-offset-4">
            Sí, abandonar
          </button>
          <button type="button" onClick={() => setConfirmAbandon(false)} className="text-ink/70">
            Seguir
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmAbandon(true)} className="text-sm text-ink/70 hover:text-ink">
          Abandonar sesión
        </button>
      )}

      <FocusEndOptions running={!paused} timed={session.plannedMinutes !== null} />
    </section>
  );
}
