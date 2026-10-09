'use client';

import { useState, useEffect } from 'react';
import { useHabitLevels } from '@/hooks/useHabitLevels';
import type { EvolutionPeriod } from '@/hooks/useHabitLevels';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { logger } from '@/lib/logger';

interface HabitEvolutionProps {
  readonly habitId: string;
  readonly shouldSuggestAdvance: boolean;
  readonly currentLevel: number;
  readonly maxLevel: number;
  readonly onAdvanced?: () => void;
  readonly onDecreased?: () => void;
}

function PeriodBar({
  period,
  isCurrent,
}: {
  readonly period: EvolutionPeriod;
  readonly isCurrent: boolean;
}): React.ReactElement {
  return (
    <div className="flex items-center gap-3">
      <div className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-meta font-medium tabular-nums ${
        isCurrent
          ? 'bg-ink text-canvas'
          : 'border border-ink/30 text-ink'
      }`}>
        {period.levelNumber}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <span className="text-meta font-medium truncate text-ink">
            {period.label ?? `Nivel ${period.levelNumber}`}
          </span>
          <span className="text-meta tabular-nums text-ink/70">
            {period.completionRate}% · {period.daysInLevel}d
          </span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden bg-ink/10">
          <div
            className="h-full rounded-full bg-ink transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${period.completionRate}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export default function HabitEvolution({
  habitId,
  shouldSuggestAdvance,
  currentLevel,
  maxLevel,
  onAdvanced,
  onDecreased,
}: HabitEvolutionProps): React.ReactElement | null {
  const { evolution, fetchEvolution, advanceLevel } = useHabitLevels(habitId);
  const [advancing, setAdvancing] = useState(false);
  const [decreasing, setDecreasing] = useState(false);
  const [showDecreaseConfirm, setShowDecreaseConfirm] = useState(false);

  useEffect(() => {
    fetchEvolution();
  }, [fetchEvolution]);

  const handleAdvance = async (): Promise<void> => {
    setAdvancing(true);
    const result = await advanceLevel();
    setAdvancing(false);
    if (result) {
      fetchEvolution();
      onAdvanced?.();
    }
  };

  const confirmDecrease = (): void => {
    setShowDecreaseConfirm(true);
  };

  const executeDecrease = async (): Promise<void> => {
    setDecreasing(true);
    try {
      const response = await fetch(`/api/habits/${habitId}/decrease-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al bajar de nivel');
      }

      fetchEvolution();
      onDecreased?.();
      setShowDecreaseConfirm(false);
    } catch (error) {
      logger.error('Error al bajar de nivel', { error: String(error) });
    } finally {
      setDecreasing(false);
    }
  };

  const handleDecrease = (): void => {
    if (showDecreaseConfirm) {
      executeDecrease();
    } else {
      confirmDecrease();
    }
  };

  const isMaxLevel = currentLevel >= maxLevel;
  const canDecrease = currentLevel > 1;

  const buttonBase = 'flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-meta font-medium transition-opacity active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed';
  const advanceButtonClass = shouldSuggestAdvance
    ? 'border-ink bg-ink text-canvas'
    : 'border-ink/20 text-ink/70';
  const decreaseButtonClass = showDecreaseConfirm
    ? 'border-ink bg-ink/10 text-ink'
    : 'border-ink/20 text-ink/70';

  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-2">
        <h3 className="text-sm font-semibold text-ink">
          Evolución
        </h3>
        <span className="text-meta tabular-nums text-ink/70">
          Nivel {currentLevel}/{maxLevel}
        </span>
      </div>

      {evolution?.periods && evolution.periods.length > 0 ? (
        <div className="space-y-2">
          {evolution.periods.map((period) => (
            <PeriodBar
              key={period.levelNumber}
              period={period}
              isCurrent={period.levelNumber === currentLevel}
            />
          ))}
        </div>
      ) : (
        <p className="text-meta text-ink/70">Cargando evolución...</p>
      )}

      <div className="flex gap-2">
        {!isMaxLevel && (
          <button
            onClick={handleAdvance}
            disabled={advancing}
            className={`${buttonBase} ${advanceButtonClass}`}
          >
            <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
            {advancing ? 'Avanzando...' : 'Subir de nivel'}
          </button>
        )}

        {canDecrease && (
          <button
            onClick={handleDecrease}
            disabled={decreasing}
            className={`${buttonBase} ${decreaseButtonClass}`}
            title={showDecreaseConfirm ? 'Pulsa de nuevo para confirmar' : 'Bajar de nivel'}
          >
            <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
            {decreasing ? 'Bajando...' : showDecreaseConfirm ? 'Confirmar' : 'Bajar de nivel'}
          </button>
        )}
      </div>

      {isMaxLevel && (
        <p className="text-meta font-medium text-ink">Nivel máximo alcanzado</p>
      )}
    </div>
  );
}
