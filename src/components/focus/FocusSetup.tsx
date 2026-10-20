'use client';

import { useState } from 'react';
import { DISTRICTS } from '@/data/town-buildings';
import type { FocusKind } from '@/lib/focus-sessions';
import {
  DEFAULT_FOCUS_MINUTES,
  FOCUS_DURATION_OPTIONS,
  FOCUS_KIND_OPTIONS,
  type StartFocusRequest,
} from '@/components/focus/focus-ui';

export interface FocusHabitOption {
  readonly id: string;
  readonly name: string;
}

interface FocusSetupProps {
  readonly habits: readonly FocusHabitOption[];
  readonly busy: boolean;
  readonly onStart: (request: StartFocusRequest) => void;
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

/** Lo que cada tipo de sesión levanta en el Pueblo: el tipo elegido decide el edificio. */
export function describeBuildTarget(kind: FocusKind): string {
  const district = DISTRICTS.find((d) => d.kind === kind);
  if (!district) return 'Esta sesión suma horas a tu pueblo.';
  return `Construye en tu pueblo: ${district.name.toLowerCase()} (${district.districtName.toLowerCase()}). Las horas nunca se pierden aunque tu plan aún no muestre ese barrio.`;
}

export default function FocusSetup({ habits, busy, onStart }: FocusSetupProps): React.ReactElement {
  const [kind, setKind] = useState<FocusKind>('lectura');
  const [plannedMinutes, setPlannedMinutes] = useState<number | null>(DEFAULT_FOCUS_MINUTES);
  const [habitId, setHabitId] = useState<string>('');

  return (
    <section aria-label="Preparar sesión de foco" className="space-y-5 rounded-xl bg-field p-4">
      <div className="space-y-2">
        <ChipGroup label="Qué vas a hacer" options={FOCUS_KIND_OPTIONS} value={kind} onChange={setKind} />
        <p className="text-meta text-ink/70">{describeBuildTarget(kind)}</p>
      </div>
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

      <button
        type="button"
        disabled={busy}
        onClick={() => onStart({ kind, plannedMinutes, habitId: habitId || null })}
        className="w-full rounded-full bg-ink px-6 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:opacity-40"
      >
        Empezar
      </button>
    </section>
  );
}
