'use client';

import { useCallback } from 'react';
import { Check, Play, Square } from 'lucide-react';
import { useTimer } from '@/hooks/useTimer';

interface InitiativeCheckinButtonProps {
  readonly initiativeId: string;
  readonly trackingType: 'binary' | 'quantity' | 'timer';
  readonly targetValue: number | null;
  readonly unit: string | null;
  readonly currentValue: number | null;
  readonly isCheckedIn: boolean;
  readonly checking: boolean;
  readonly color?: string;
  readonly onCheckin: (value?: number) => void;
}

function formatTimerDisplay(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function BinaryCheckin({
  isCheckedIn,
  checking,
  onCheckin,
}: {
  readonly isCheckedIn: boolean;
  readonly checking: boolean;
  readonly onCheckin: () => void;
}): React.ReactElement {
  return (
    <button
      onClick={onCheckin}
      disabled={checking}
      className={`w-full py-3 rounded-lg font-semibold text-sm transition-opacity ${
        isCheckedIn ? 'border border-ink text-ink' : 'bg-ink text-canvas'
      } ${checking ? 'opacity-50 cursor-not-allowed' : 'active:opacity-60'}`}
      aria-label={isCheckedIn ? 'Deshacer check-in' : 'Hacer check-in'}
    >
      {isCheckedIn ? (
        <span className="flex items-center justify-center gap-2">
          <Check className="w-[18px] h-[18px]" strokeWidth={1.5} />
          Completado
        </span>
      ) : (
        'Check-in'
      )}
    </button>
  );
}

function QuantityCheckin({
  currentValue,
  targetValue,
  unit,
  checking,
  onCheckin,
}: {
  readonly currentValue: number;
  readonly targetValue: number;
  readonly unit: string;
  readonly checking: boolean;
  readonly onCheckin: (value: number) => void;
}): React.ReactElement {
  const progressPct = Math.min((currentValue / Math.max(targetValue, 1)) * 100, 100);
  const isComplete = currentValue >= targetValue;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium tabular-nums text-ink">
          {currentValue}/{targetValue} {unit}
        </span>
        {isComplete && (
          <span className="flex items-center gap-1 text-meta font-medium text-ink">
            <Check className="w-4 h-4" strokeWidth={1.5} />
            Completado
          </span>
        )}
      </div>

      <div className="w-full h-1.5 rounded-full overflow-hidden bg-ink/10">
        <div
          className="h-full rounded-full bg-ink transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => onCheckin(-1)}
          disabled={checking || currentValue <= 0}
          className={`flex-1 py-2.5 rounded-lg font-semibold text-sm transition-opacity border border-ink/10 text-ink ${
            checking || currentValue <= 0
              ? 'opacity-40 cursor-not-allowed'
              : 'active:opacity-60'
          }`}
          aria-label="Decrementar"
        >
          −
        </button>
        <button
          onClick={() => onCheckin(1)}
          disabled={checking}
          className={`flex-1 py-2.5 rounded-lg font-semibold text-sm transition-opacity bg-ink text-canvas ${
            checking ? 'opacity-40 cursor-not-allowed' : 'active:opacity-60'
          }`}
          aria-label="Incrementar"
        >
          +
        </button>
      </div>
    </div>
  );
}

function TimerCheckin({
  initiativeId,
  currentValue,
  targetValue,
  unit,
  onCheckin,
}: {
  readonly initiativeId: string;
  readonly currentValue: number;
  readonly targetValue: number;
  readonly unit: string;
  readonly onCheckin: (value: number) => void;
}): React.ReactElement {
  const { isRunning, elapsedSeconds, start, stop } = useTimer();
  const timerKey = `init-${initiativeId}`;
  const running = isRunning(timerKey);
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const displayValue = currentValue + elapsedMinutes;
  const progressPct = Math.min((displayValue / Math.max(targetValue, 1)) * 100, 100);

  const handleToggleTimer = useCallback((): void => {
    if (running) {
      const minutes = stop();
      if (minutes > 0) {
        onCheckin(minutes);
      }
    } else {
      start(timerKey);
    }
  }, [running, stop, start, timerKey, onCheckin]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium tabular-nums text-ink">
          {displayValue}/{targetValue} {unit}
        </span>
        {running && (
          <span className="text-meta font-mono tabular-nums text-ink/60">
            {formatTimerDisplay(elapsedSeconds)}
          </span>
        )}
      </div>

      <div className="w-full h-1.5 rounded-full overflow-hidden bg-ink/10">
        <div
          className="h-full rounded-full bg-ink transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <button
        onClick={handleToggleTimer}
        className={`w-full py-3 rounded-lg font-semibold text-sm transition-opacity active:opacity-60 ${
          running ? 'border border-ink text-ink' : 'bg-ink text-canvas'
        }`}
        aria-label={running ? 'Detener temporizador' : 'Iniciar temporizador'}
      >
        <span className="flex items-center justify-center gap-2">
          {running ? <Square className="w-[18px] h-[18px]" strokeWidth={1.5} /> : <Play className="w-[18px] h-[18px]" strokeWidth={1.5} />}
          {running ? 'Detener' : 'Iniciar'}
        </span>
      </button>
    </div>
  );
}

export default function InitiativeCheckinButton({
  initiativeId,
  trackingType,
  targetValue,
  unit,
  currentValue,
  isCheckedIn,
  checking,
  onCheckin,
}: InitiativeCheckinButtonProps): React.ReactElement {
  if (trackingType === 'timer' && targetValue !== null && unit !== null) {
    return (
      <TimerCheckin
        initiativeId={initiativeId}
        currentValue={currentValue ?? 0}
        targetValue={targetValue}
        unit={unit}
        onCheckin={onCheckin}
      />
    );
  }

  if (trackingType === 'quantity' && targetValue !== null && unit !== null) {
    return (
      <QuantityCheckin
        currentValue={currentValue ?? 0}
        targetValue={targetValue}
        unit={unit}
        checking={checking}
        onCheckin={onCheckin}
      />
    );
  }

  return (
    <BinaryCheckin
      isCheckedIn={isCheckedIn}
      checking={checking}
      onCheckin={() => onCheckin()}
    />
  );
}
