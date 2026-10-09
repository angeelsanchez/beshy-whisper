'use client';

import { useState } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { logger } from '@/lib/logger';

interface HabitLevelRowProps {
  readonly habitId: string;
  readonly habitName: string;
  readonly shouldSuggestAdvance: boolean;
  readonly currentLevel: number;
  readonly maxLevel: number;
  readonly onChanged?: () => void;
}

export default function HabitLevelRow({
  habitId,
  habitName,
  shouldSuggestAdvance,
  currentLevel,
  maxLevel,
  onChanged,
}: HabitLevelRowProps): React.ReactElement {
  const [advancing, setAdvancing] = useState(false);
  const [decreasing, setDecreasing] = useState(false);
  const [confirmDecrease, setConfirmDecrease] = useState(false);

  const isMaxLevel = currentLevel >= maxLevel;
  const canDecrease = currentLevel > 1;

  const text = 'text-ink';
  const muted = 'text-ink/70';

  const handleAdvance = async (): Promise<void> => {
    setAdvancing(true);
    try {
      const res = await fetch(`/api/habits/${habitId}/advance-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      if (res.ok) onChanged?.();
    } catch (error) {
      logger.error('Error al subir de nivel', { error: String(error) });
    } finally {
      setAdvancing(false);
    }
  };

  const handleDecrease = async (): Promise<void> => {
    if (!confirmDecrease) {
      setConfirmDecrease(true);
      return;
    }
    setDecreasing(true);
    try {
      const res = await fetch(`/api/habits/${habitId}/decrease-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      if (res.ok) onChanged?.();
    } catch (error) {
      logger.error('Error al bajar de nivel', { error: String(error) });
    } finally {
      setDecreasing(false);
      setConfirmDecrease(false);
    }
  };

  const btnBase = 'p-1.5 rounded-lg border transition-opacity active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed';
  const btnUp = shouldSuggestAdvance
    ? 'border-ink bg-ink text-canvas'
    : 'border-ink/20 text-ink/70';
  const btnDown = confirmDecrease
    ? 'border-ink bg-ink/10 text-ink'
    : 'border-ink/20 text-ink/70';

  return (
    <div className="flex items-center gap-2">
      <span className={`flex-1 text-sm font-medium truncate ${text}`}>
        {habitName}
      </span>

      {isMaxLevel ? (
        <span className="text-meta font-medium whitespace-nowrap text-ink">Máx</span>
      ) : (
        <span className={`text-meta tabular-nums whitespace-nowrap ${muted}`}>
          Nivel {currentLevel}/{maxLevel}
        </span>
      )}

      {!isMaxLevel && (
        <button
          onClick={handleAdvance}
          disabled={advancing}
          className={`${btnBase} ${btnUp}`}
          title="Subir de nivel"
        >
          <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
        </button>
      )}

      {canDecrease && (
        <button
          onClick={handleDecrease}
          disabled={decreasing}
          className={`${btnBase} ${btnDown}`}
          title={confirmDecrease ? 'Pulsa de nuevo para confirmar' : 'Bajar de nivel'}
        >
          <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}
