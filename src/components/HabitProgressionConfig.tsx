'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, X, Loader2, Check, ChevronDown, ChevronUp } from 'lucide-react';
import FormError from '@/components/habit-wizard/FormError';
import { useHabitLevels, type LevelInput } from '@/hooks/useHabitLevels';
import type { Habit } from '@/hooks/useHabits';

const MIN_LEVELS = 2;
const MAX_LEVELS = 10;

const LEVEL_SUGGESTIONS = [
  { label: 'Empezar suave', hint: 'Tan fácil que no puedas fallar' },
  { label: 'Coger ritmo', hint: 'Un pequeño paso más' },
  { label: 'Consolidar', hint: 'Ya es parte de ti' },
  { label: 'Dominar', hint: 'Nivel avanzado' },
  { label: 'Experto', hint: 'Máximo rendimiento' },
];

interface HabitProgressionConfigProps {
  readonly habit: Habit;
  readonly onSaved?: () => void;
}

interface LevelFormData {
  levelNumber: number;
  label: string;
  weeklyTarget: string;
  targetValue: string;
}

function createEmptyLevel(levelNumber: number): LevelFormData {
  const suggestion = LEVEL_SUGGESTIONS[levelNumber - 1] ?? LEVEL_SUGGESTIONS[4];
  return {
    levelNumber,
    label: suggestion.label,
    weeklyTarget: '',
    targetValue: '',
  };
}

export default function HabitProgressionConfig({
  habit,
  onSaved,
}: HabitProgressionConfigProps): React.ReactElement {
  const { levels, loading, saveLevels } = useHabitLevels(habit.id);
  const [expanded, setExpanded] = useState(false);
  const [formLevels, setFormLevels] = useState<LevelFormData[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const hasProgression = habit.has_progression;
  const isQuantity = habit.tracking_type === 'quantity' || habit.tracking_type === 'timer';
  const isWeeklyMode = habit.frequency_mode === 'weekly_count';

  useEffect(() => {
    if (levels.length > 0) {
      setFormLevels(
        levels.map(l => ({
          levelNumber: l.level_number,
          label: l.label ?? LEVEL_SUGGESTIONS[l.level_number - 1]?.label ?? '',
          weeklyTarget: l.weekly_target?.toString() ?? '',
          targetValue: l.target_value?.toString() ?? '',
        }))
      );
    } else if (!hasProgression) {
      setFormLevels([
        createEmptyLevel(1),
        createEmptyLevel(2),
        createEmptyLevel(3),
      ]);
    }
  }, [levels, hasProgression]);

  const updateLevel = useCallback((index: number, field: keyof LevelFormData, value: string) => {
    setFormLevels(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
    setSuccess(false);
  }, []);

  const addLevel = useCallback(() => {
    if (formLevels.length >= MAX_LEVELS) return;
    setFormLevels(prev => [...prev, createEmptyLevel(prev.length + 1)]);
    setSuccess(false);
  }, [formLevels.length]);

  const removeLevel = useCallback((index: number) => {
    if (formLevels.length <= MIN_LEVELS) return;
    setFormLevels(prev => {
      const updated = prev.filter((_, i) => i !== index);
      return updated.map((l, i) => ({ ...l, levelNumber: i + 1 }));
    });
    setSuccess(false);
  }, [formLevels.length]);

  const handleSave = async (): Promise<void> => {
    setError('');
    setSuccess(false);

    if (formLevels.length < MIN_LEVELS) {
      setError(`Debes definir al menos ${MIN_LEVELS} niveles`);
      return;
    }

    const levelsToSave: LevelInput[] = formLevels.map((l, idx) => {
      const level: LevelInput = {
        levelNumber: idx + 1,
        label: l.label.trim() || undefined,
      };

      if (isWeeklyMode && l.weeklyTarget) {
        const wt = parseInt(l.weeklyTarget, 10);
        if (!isNaN(wt) && wt >= 1 && wt <= 7) {
          level.weeklyTarget = wt;
        }
      }

      if (isQuantity && l.targetValue) {
        const tv = parseFloat(l.targetValue);
        if (!isNaN(tv) && tv > 0) {
          level.targetValue = tv;
        }
      }

      return level;
    });

    setSaving(true);
    const result = await saveLevels(levelsToSave);
    setSaving(false);

    if (result) {
      setSuccess(true);
      onSaved?.();
    } else {
      setError('No se pudo guardar la configuración');
    }
  };

  const text = 'text-ink';
  const muted = 'text-ink/70';
  const inputBg = 'bg-field border-ink/20 focus:border-ink focus:outline-none';

  if (loading) {
    return (
      <div className={`border-t border-ink/10 pt-4 ${text}`}>
        <div className={`flex items-center gap-2 text-meta ${muted}`}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
          Cargando...
        </div>
      </div>
    );
  }

  return (
    <div className={`border-t border-ink/10 pt-2 ${text}`}>
      <button
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between py-2 transition-opacity active:opacity-60"
      >
        <div className="text-left">
          <h3 className="text-sm font-semibold">
            Progresión
            {hasProgression && (
              <span className={`ml-2 text-meta font-normal ${muted}`}>Activa</span>
            )}
          </h3>
          {!expanded && (
            <p className={`text-meta ${muted}`}>
              {hasProgression
                ? `${levels.length} niveles configurados`
                : 'Empieza pequeño, crece gradualmente'
              }
            </p>
          )}
        </div>
        {expanded
          ? <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
          : <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
        }
      </button>

      {expanded && (
        <div className="pt-2 pb-2 space-y-4">
          <p className={`text-meta leading-relaxed ${muted}`}>
            El truco está en empezar ridículamente fácil. Un hábito debe establecerse antes de poder mejorarse.
          </p>

          <div className="space-y-3">
            {formLevels.map((level, idx) => {
              const suggestion = LEVEL_SUGGESTIONS[idx];
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-ink/10"
                >
                  <div className="flex items-center gap-3 p-3 pb-2">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-meta font-medium tabular-nums bg-ink text-canvas"
                    >
                      {level.levelNumber}
                    </div>
                    <input
                      type="text"
                      value={level.label}
                      onChange={(e) => updateLevel(idx, 'label', e.target.value)}
                      placeholder={suggestion?.label ?? `Nivel ${level.levelNumber}`}
                      maxLength={50}
                      aria-label={`Nombre del nivel ${level.levelNumber}`}
                      className={`flex-1 text-sm font-medium bg-transparent border-0 p-0 focus:ring-0 placeholder:text-ink/60 ${text}`}
                    />
                    {formLevels.length > MIN_LEVELS && (
                      <button
                        onClick={() => removeLevel(idx)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center transition-opacity text-ink/70 active:opacity-60"
                        title="Eliminar nivel"
                        aria-label="Eliminar nivel"
                      >
                        <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>

                  {(isWeeklyMode || isQuantity) && (
                    <div className="flex gap-2 px-3 pb-3">
                      {isWeeklyMode && (
                        <div className="flex-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              max={7}
                              value={level.weeklyTarget}
                              onChange={(e) => updateLevel(idx, 'weeklyTarget', e.target.value)}
                              placeholder={String(Math.min(idx + 1, 7))}
                              aria-label={`Días por semana del nivel ${level.levelNumber}`}
                              className={`w-12 text-center text-sm tabular-nums p-1.5 rounded-lg border ${inputBg} ${text}`}
                            />
                            <span className={`text-meta ${muted}`}>días/semana</span>
                          </div>
                        </div>
                      )}

                      {isQuantity && (
                        <div className="flex-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              step="any"
                              value={level.targetValue}
                              onChange={(e) => updateLevel(idx, 'targetValue', e.target.value)}
                              placeholder={String((idx + 1) * 10)}
                              aria-label={`Objetivo del nivel ${level.levelNumber}`}
                              className={`w-16 text-center text-sm tabular-nums p-1.5 rounded-lg border ${inputBg} ${text}`}
                            />
                            <span className={`text-meta ${muted}`}>{habit.unit ?? 'uds'}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {suggestion?.hint && idx < 3 && (
                    <div className="px-3 pb-2 -mt-1">
                      <p className={`text-meta ${muted}`}>{suggestion.hint}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {formLevels.length < MAX_LEVELS && (
            <button
              onClick={addLevel}
              className="inline-flex items-center gap-2 py-2 text-sm font-medium text-ink/70 transition-colors hover:text-ink active:opacity-60"
            >
              <Plus className="w-[18px] h-[18px]" strokeWidth={1.5} />
              Añadir nivel
            </button>
          )}

          {error && <FormError message={error} />}

          {success && (
            <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <Check className="w-[18px] h-[18px]" strokeWidth={1.5} />
              Guardado
            </p>
          )}

          <button
            onClick={handleSave}
            disabled={saving || formLevels.length < MIN_LEVELS}
            className="w-full py-3 rounded-lg text-sm font-semibold transition-opacity flex items-center justify-center gap-2 bg-ink text-canvas active:opacity-60 disabled:opacity-40"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                Guardando...
              </>
            ) : hasProgression ? (
              'Guardar cambios'
            ) : (
              'Activar progresión'
            )}
          </button>
        </div>
      )}
    </div>
  );
}
