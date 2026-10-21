'use client';

import InitiativeSheet from '@/components/InitiativeSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';
import { buildTargetName, formatMinutes } from '@/lib/build-targets';
import { viewActiveMs } from '@/components/focus/focus-ui';

const MS_PER_MINUTE = 60_000;
/** Por debajo de esto el servidor no cuenta nada (`computeValidMinutes` redondea hacia abajo). */
const MIN_COUNTED_MINUTES = 1;

export type FocusEndConfirmCopy =
  | { readonly kind: 'too_short'; readonly message: string }
  | { readonly kind: 'capped'; readonly message: string }
  | { readonly kind: 'counts'; readonly minutes: number; readonly message: string };

export interface FocusEndConfirmInput {
  readonly session: FocusSessionView;
  readonly nowMs: number;
  /** Minutos que quedan del tope diario; `null` si no se sabe. */
  readonly remainingTodayMinutes: number | null;
}

/** Lo que se le dice antes de terminar: cuánto sumará (estimado; el servidor recalcula). */
export function focusEndConfirmCopy({ session, nowMs, remainingTodayMinutes }: FocusEndConfirmInput): FocusEndConfirmCopy {
  const elapsed = Math.floor(viewActiveMs(session, nowMs) / MS_PER_MINUTE);
  if (elapsed < MIN_COUNTED_MINUTES) return { kind: 'too_short', message: 'Menos de 1 minuto no suma. ¿Seguir?' };
  const minutes = remainingTodayMinutes === null ? elapsed : Math.min(elapsed, Math.max(0, remainingTodayMinutes));
  if (minutes < MIN_COUNTED_MINUTES) {
    return { kind: 'capped', message: 'Ya has llegado al tope de hoy: esta sesión no sumará.' };
  }
  const verb = minutes === MIN_COUNTED_MINUTES ? 'Sumará' : 'Sumarán';
  const building = buildTargetName(session.kind).toLowerCase();
  return { kind: 'counts', minutes, message: `${verb} ${formatMinutes(minutes)} a tu ${building}.` };
}

interface FocusEndConfirmSheetProps extends FocusEndConfirmInput {
  readonly busy: boolean;
  /** Seguir con la sesión (reanudándola si estaba en pausa). */
  readonly onContinue: () => void;
  readonly onFinish: () => void;
}

const PRIMARY =
  'flex-1 rounded-full bg-ink px-4 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:opacity-40';
const SECONDARY =
  'flex-1 rounded-full border border-ink/10 px-4 py-3 text-base text-ink transition-opacity duration-150 active:opacity-60 disabled:opacity-40';

/** Confirmación de «Terminar» antes de tiempo. Con menos de 1 minuto, lo propuesto es seguir. */
export default function FocusEndConfirmSheet({ busy, onContinue, onFinish, ...input }: FocusEndConfirmSheetProps): React.ReactElement {
  const copy = focusEndConfirmCopy(input);
  const tooShort = copy.kind === 'too_short';

  return (
    <InitiativeSheet title="¿Terminar ahora?" titleId="focus-end-confirm-title" onClose={onContinue}>
      <div className="space-y-4">
        <p className="text-base tabular-nums text-ink">{copy.message}</p>
        {tooShort ? (
          <div className="flex gap-3">
            <button type="button" disabled={busy} onClick={onFinish} className={SECONDARY}>
              Cerrar
            </button>
            <button type="button" disabled={busy} onClick={onContinue} className={PRIMARY}>
              Seguir
            </button>
          </div>
        ) : (
          <div className="flex gap-3">
            <button type="button" disabled={busy} onClick={onContinue} className={SECONDARY}>
              Seguir
            </button>
            <button type="button" disabled={busy} onClick={onFinish} className={PRIMARY}>
              Terminar
            </button>
          </div>
        )}
      </div>
    </InitiativeSheet>
  );
}
