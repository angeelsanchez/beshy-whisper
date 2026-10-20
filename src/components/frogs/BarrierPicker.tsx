'use client';

import { FROG_BARRIERS, FROG_TEMPLATES, type FrogBarrier } from '@/data/frog-templates';

interface BarrierPickerProps {
  readonly value: FrogBarrier | null;
  readonly onChange: (barrier: FrogBarrier | null) => void;
  readonly disabled?: boolean;
}

export default function BarrierPicker({ value, onChange, disabled = false }: BarrierPickerProps): React.ReactElement {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">¿Qué te frena?</legend>
      <div className="flex flex-wrap gap-2">
        {FROG_BARRIERS.map((barrier) => {
          const selected = value === barrier;
          return (
            <button
              key={barrier}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? null : barrier)}
              className={`min-h-[36px] rounded-full border px-3 text-meta transition-colors disabled:opacity-40 ${
                selected ? 'border-ink bg-ink text-canvas' : 'border-ink/10 text-ink/70 hover:text-ink'
              }`}
            >
              {FROG_TEMPLATES[barrier].label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
