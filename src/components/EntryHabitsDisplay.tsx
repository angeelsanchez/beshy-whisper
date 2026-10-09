'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { ChevronDown, ChevronUp, Check } from 'lucide-react';
import AppIcon from '@/components/AppIcon';

interface HabitSnapshot {
  id: string;
  habit_id: string;
  habit_name: string;
  habit_icon: string | null;
  habit_color: string;
  tracking_type: 'binary' | 'quantity' | 'timer';
  target_value: number | null;
  unit: string | null;
  completed_value: number | null;
  is_completed: boolean;
}

interface EntryHabitsDisplayProps {
  readonly entryId: string;
}

function formatSnapshotValue(value: number | null, unit: string | null): string {
  if (value === null) return '';
  const rounded = value % 1 === 0 ? String(value) : value.toFixed(1);
  return unit ? `${rounded} ${unit}` : rounded;
}

export default function EntryHabitsDisplay({ entryId }: EntryHabitsDisplayProps): React.ReactElement | null {
  const [snapshots, setSnapshots] = useState<HabitSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (entryId.startsWith('temp-')) {
      setLoading(false);
      return;
    }

    const fetchSnapshots = async () => {
      try {
        const { data, error } = await supabase
          .from('entry_habit_snapshots')
          .select('*')
          .eq('entry_id', entryId)
          .order('created_at', { ascending: true });

        if (error) {
          setLoading(false);
          return;
        }

        setSnapshots(data ?? []);
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    };

    fetchSnapshots();
  }, [entryId]);

  if (loading || snapshots.length === 0) return null;

  const completedCount = snapshots.filter(s => s.is_completed).length;

  const ChevronIcon = expanded ? ChevronUp : ChevronDown;

  return (
    <div className="mt-3">
      <button
        onClick={() => setExpanded(prev => !prev)}
        aria-expanded={expanded}
        className="flex min-h-11 items-center gap-1.5 text-meta text-ink/70 transition-opacity duration-150 active:opacity-60"
      >
        <span className="tabular-nums">{completedCount}/{snapshots.length} hábitos</span>
        <ChevronIcon size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>

      {expanded && (
        <ul className="border-t border-ink/10">
          {snapshots.map(snap => (
            <li
              key={snap.id}
              className="flex items-center gap-2.5 border-b border-ink/10 py-2 text-sm text-ink"
            >
              {snap.habit_icon && (
                <AppIcon identifier={snap.habit_icon} type="habit" className="h-4 w-4 shrink-0" />
              )}

              <span className={`min-w-0 flex-1 truncate ${snap.is_completed ? '' : 'text-ink/60'}`}>
                {snap.habit_name}
              </span>

              {snap.tracking_type !== 'binary' && snap.completed_value !== null && snap.completed_value > 0 && (
                <span className="shrink-0 text-meta tabular-nums text-ink/60">
                  {formatSnapshotValue(snap.completed_value, snap.unit)}
                  {snap.target_value ? `/${formatSnapshotValue(snap.target_value, null)}` : ''}
                </span>
              )}

              {snap.is_completed ? (
                <Check size={16} strokeWidth={1.5} className="shrink-0" aria-label="Completado" />
              ) : (
                <span className="shrink-0 text-meta text-ink/60">Pendiente</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
