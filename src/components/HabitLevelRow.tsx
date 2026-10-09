'use client';

import { useState } from 'react';
import { ChevronUp, ChevronDown, Award } from 'lucide-react';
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
  const muted = 'text-ink/50';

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

  const btnBase = `p-1.5 rounded-lg transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed`;
  const btnUp = shouldSuggestAdvance
    ? ('bg-success/10 text-success hover:bg-success/20')
    : ('bg-ink/5 text-ink/60 hover:bg-ink/10');
  const btnDown = confirmDecrease
    ? ('bg-danger/10 text-danger hover:bg-danger/20')
    : ('bg-ink/5 text-ink/60 hover:bg-ink/10');

  return (
    <div className="flex items-center gap-2">
      <span className={`flex-1 text-sm font-medium truncate ${text}`}>
        {habitName}
      </span>

      {isMaxLevel ? (
        <div className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-accent/10 text-accent">
          <Award className="w-3 h-3" strokeWidth={2} />
          Máx
        </div>
      ) : (
        <span className={`text-xs tabular-nums whitespace-nowrap ${muted}`}>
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
          <ChevronUp className="w-4 h-4" strokeWidth={2.5} />
        </button>
      )}

      {canDecrease && (
        <button
          onClick={handleDecrease}
          disabled={decreasing}
          className={`${btnBase} ${btnDown}`}
          title={confirmDecrease ? 'Pulsa de nuevo para confirmar' : 'Bajar de nivel'}
        >
          <ChevronDown className="w-4 h-4" strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}
