'use client';

import { useEffect, useState } from 'react';
import { FIRST_STEP_MINUTES } from '@/lib/frogs';
import { formatCountdown, remainingSeconds } from '@/utils/countdown';
import { SECONDARY_BUTTON_CLASS } from '@/components/frogs/frog-styles';

const TICK_MS = 500;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const FIRST_STEP_MS = FIRST_STEP_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND;

type TimerState = { readonly phase: 'idle' } | { readonly phase: 'running'; readonly endsAt: number } | { readonly phase: 'finished' };

interface FirstStepTimerProps {
  readonly onStepDone: () => void;
  readonly disabled?: boolean;
}

/** Cuenta atrás tranquila de 2 minutos: sin sonido ni animación; al terminar solo pregunta. */
export default function FirstStepTimer({ onStepDone, disabled = false }: FirstStepTimerProps): React.ReactElement {
  const [state, setState] = useState<TimerState>({ phase: 'idle' });
  const [now, setNow] = useState(() => Date.now());
  const endsAt = state.phase === 'running' ? state.endsAt : null;

  useEffect(() => {
    if (endsAt === null) return;
    const tick = (): void => {
      const current = Date.now();
      setNow(current);
      if (remainingSeconds(endsAt, current) === 0) setState({ phase: 'finished' });
    };
    const interval = setInterval(tick, TICK_MS);
    return () => clearInterval(interval);
  }, [endsAt]);

  const seconds = endsAt === null ? 0 : remainingSeconds(endsAt, now);

  const start = (): void => {
    const current = Date.now();
    setNow(current);
    setState({ phase: 'running', endsAt: current + FIRST_STEP_MS });
  };

  if (state.phase === 'running') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm tabular-nums" role="timer" aria-label={`Quedan ${formatCountdown(seconds)}`}>
          {formatCountdown(seconds)}
        </span>
        <button type="button" onClick={() => setState({ phase: 'idle' })} className={SECONDARY_BUTTON_CLASS}>
          Parar
        </button>
      </div>
    );
  }

  if (state.phase === 'finished') {
    return (
      <div role="status" className="flex flex-wrap items-center gap-3">
        <span className="text-sm">¿Lo has hecho?</span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setState({ phase: 'idle' });
            onStepDone();
          }}
          className={SECONDARY_BUTTON_CLASS}
        >
          Sí, hecho
        </button>
        <button type="button" onClick={() => setState({ phase: 'idle' })} className={SECONDARY_BUTTON_CLASS}>
          Aún no
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={start}
      className={SECONDARY_BUTTON_CLASS}
    >
      Empezar {FIRST_STEP_MINUTES} min
    </button>
  );
}
