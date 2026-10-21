'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import AppIcon from '@/components/AppIcon';
import { HabitCheckCircle } from '@/components/HabitCheck';

interface ShareableHabit {
  id: string;
  name: string;
  icon: string | null;
  color: string;
  tracking_type: 'binary' | 'quantity' | 'timer';
  target_value: number | null;
  unit: string | null;
  is_completed: boolean;
  completed_value: number | null;
}

export interface HabitSnapshotPayload {
  habitId: string;
  habitName: string;
  habitIcon: string | null;
  habitColor: string;
  trackingType: 'binary' | 'quantity' | 'timer';
  targetValue: number | null;
  unit: string | null;
  completedValue: number | null;
  isCompleted: boolean;
}

interface WhisperHabitSelectorProps {
  readonly userId: string;
  readonly onSelectionChange: (snapshots: HabitSnapshotPayload[]) => void;
}

export default function WhisperHabitSelector({
  userId,
  onSelectionChange,
}: WhisperHabitSelectorProps): React.ReactElement | null {
  const [habits, setHabits] = useState<ShareableHabit[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    const fetchShareableHabits = async () => {
      try {
        const [habitsRes, statsRes] = await Promise.all([
          fetch('/api/habits'),
          fetch('/api/habits/stats'),
        ]);

        if (!habitsRes.ok || !statsRes.ok) {
          setLoading(false);
          return;
        }

        const habitsData = await habitsRes.json();
        const statsData = await statsRes.json();

        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        const statsMap = new Map<string, { completionsByDate: Record<string, boolean | number> }>();
        for (const stat of statsData.stats ?? []) {
          statsMap.set(stat.habitId, stat);
        }

        const shareableList: ShareableHabit[] = [];

        for (const h of habitsData.habits ?? []) {
          if (!h.is_shareable) continue;

          const stat = statsMap.get(h.id);
          const todayCompletion = stat?.completionsByDate?.[todayStr];
          const isCompleted = todayCompletion !== undefined && todayCompletion !== false;
          const completedValue = typeof todayCompletion === 'number' ? todayCompletion : null;

          shareableList.push({
            id: h.id,
            name: h.name,
            icon: h.icon,
            color: h.color,
            tracking_type: h.tracking_type,
            target_value: h.target_value,
            unit: h.unit,
            is_completed: isCompleted,
            completed_value: completedValue,
          });
        }

        setHabits(shareableList);

        const completedIds = new Set(
          shareableList.filter(h => h.is_completed).map(h => h.id)
        );
        setSelectedIds(completedIds);
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    };

    fetchShareableHabits();
  }, [userId]);

  const buildPayload = useCallback((ids: Set<string>): HabitSnapshotPayload[] => {
    return habits
      .filter(h => ids.has(h.id))
      .map(h => ({
        habitId: h.id,
        habitName: h.name,
        habitIcon: h.icon,
        habitColor: h.color,
        trackingType: h.tracking_type,
        targetValue: h.target_value,
        unit: h.unit,
        completedValue: h.completed_value,
        isCompleted: h.is_completed,
      }));
  }, [habits]);

  useEffect(() => {
    onSelectionChange(buildPayload(selectedIds));
  }, [selectedIds, buildPayload, onSelectionChange]);

  const toggleHabit = (habitId: string): void => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(habitId)) {
        next.delete(habitId);
      } else {
        next.add(habitId);
      }
      return next;
    });
  };

  if (loading || habits.length === 0) return null;

  const selectedCount = selectedIds.size;

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => setExpanded(prev => !prev)}
        aria-expanded={expanded}
        className="flex items-center gap-2 w-full py-2.5 text-sm font-medium text-ink transition-opacity active:opacity-60"
      >
        <span className="flex-1 text-left">
          Incluir mis hábitos
          {selectedCount > 0 && (
            <span className="ml-1.5 text-meta text-ink/70">
              ({selectedCount} seleccionados)
            </span>
          )}
        </span>
        {expanded
          ? <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
          : <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
        }
      </button>

      {expanded && (
        <div className="border-t border-ink/10 pt-3">
          <p className="text-meta mb-2 text-ink/70">
            Selecciona los hábitos que quieres compartir en tu whisper de la noche
          </p>
          <div className="divide-y divide-ink/10">
            {habits.map(habit => {
              const isSelected = selectedIds.has(habit.id);
              return (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => toggleHabit(habit.id)}
                  aria-pressed={isSelected}
                  className="flex items-center gap-3 w-full py-2.5 text-sm text-left text-ink transition-opacity active:opacity-60"
                >
                  <HabitCheckCircle checked={isSelected} />

                  {habit.icon && (
                    <AppIcon identifier={habit.icon} type="habit" className="w-[18px] h-[18px] flex-shrink-0" />
                  )}

                  <span className="flex-1 min-w-0 truncate">{habit.name}</span>

                  <span className="text-meta flex-shrink-0 text-ink/70">
                    {habit.is_completed ? 'Hecho' : 'Pendiente'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
