'use client';

import { useMemo, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import BuildTargetPicker from '@/components/focus/BuildTargetPicker';
import type { FocusKind } from '@/lib/focus-sessions';
import type { TownView } from '@/lib/town';
import { buildChoice, isTargetLocked, pickInitialTarget, readLastBuildTarget } from '@/lib/build-targets';
import {
  DEFAULT_FOCUS_MINUTES,
  FOCUS_DURATION_OPTIONS,
  type StartFocusRequest,
} from '@/components/focus/focus-ui';

export interface FocusHabitOption {
  readonly id: string;
  readonly name: string;
}

export interface FocusStartIntent {
  readonly request: StartFocusRequest;
  /** Base sin barrio elegido: antes de empezar se fija este como su barrio. */
  readonly chooseDistrict: boolean;
}

interface FocusSetupProps {
  readonly habits: readonly FocusHabitOption[];
  readonly busy: boolean;
  readonly town: TownView | null;
  readonly requestedTarget?: FocusKind | null;
  readonly error?: string | null;
  readonly onStart: (intent: FocusStartIntent) => void;
}

interface ChipGroupProps<T> {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

function ChipGroup<T>({ label, options, value, onChange }: ChipGroupProps<T>): React.ReactElement {
  return (
    <fieldset className="space-y-2">
      <legend className="text-meta text-ink/70">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`rounded-full border px-4 py-2 text-sm transition-colors duration-150 active:opacity-60 ${
                active ? 'border-ink bg-ink text-canvas' : 'border-ink/10 text-ink hover:border-ink/40'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function FocusSetup({ habits, busy, town, requestedTarget = null, error = null, onStart }: FocusSetupProps): React.ReactElement {
  const [stored] = useState<FocusKind | null>(() => readLastBuildTarget());
  const [picked, setPicked] = useState<FocusKind | null>(null);
  const [plannedMinutes, setPlannedMinutes] = useState<number | null>(DEFAULT_FOCUS_MINUTES);
  const [habitId, setHabitId] = useState<string>('');

  const choice = useMemo(() => buildChoice(town), [town]);
  const kind = picked && !(town && isTargetLocked(town, picked)) ? picked : pickInitialTarget({ requested: requestedTarget, stored, town });

  return (
    <section aria-label="Preparar sesión de foco" className="space-y-5 rounded-xl bg-field p-4">
      <BuildTargetPicker choice={choice} selected={kind} onSelect={setPicked} />
      <ChipGroup label="Duración" options={FOCUS_DURATION_OPTIONS} value={plannedMinutes} onChange={setPlannedMinutes} />

      {habits.length > 0 && (
        <label className="block space-y-2">
          <span className="text-meta text-ink/70">Sumar a un hábito (opcional)</span>
          <select
            value={habitId}
            onChange={(e) => setHabitId(e.target.value)}
            className="w-full rounded-lg border border-ink/10 bg-field px-3 py-2 text-base text-ink"
          >
            <option value="">Ninguno</option>
            {habits.map((habit) => (
              <option key={habit.id} value={habit.id}>{habit.name}</option>
            ))}
          </select>
        </label>
      )}

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-ink">
          <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => onStart({ request: { kind, plannedMinutes, habitId: habitId || null }, chooseDistrict: choice.needsDistrictChoice })}
        className="w-full rounded-full bg-ink px-6 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:opacity-40"
      >
        Empezar a construir
      </button>
    </section>
  );
}
