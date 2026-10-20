'use client';

import { useId, type ReactElement } from 'react';
import { Check } from 'lucide-react';
import LockedNote from '@/components/frogs/LockedNote';
import BuildingGlyph from '@/components/focus/BuildingGlyph';
import type { FocusKind } from '@/lib/focus-sessions';
import { baseDistrictConfirmation, type BuildCard, type BuildChoice } from '@/lib/build-targets';

const PERCENT = 100;
const ALL_DISTRICTS_NOTE = 'Con Plus puedes construir en todos los barrios.';

interface BuildTargetPickerProps {
  readonly choice: BuildChoice;
  readonly selected: FocusKind;
  readonly onSelect: (kind: FocusKind) => void;
}

interface CardOptionProps {
  readonly card: BuildCard;
  readonly group: string;
  readonly checked: boolean;
  readonly onSelect: (kind: FocusKind) => void;
}

function cardClass(locked: boolean, checked: boolean): string {
  if (locked) return 'cursor-not-allowed border-ink/10';
  return checked ? 'cursor-pointer border-ink bg-ink/5' : 'cursor-pointer border-ink/10 hover:border-ink/40';
}

function CardOption({ card, group, checked, onSelect }: CardOptionProps): ReactElement {
  const { target, locked, levelName, progressLine, progress } = card;
  const detailId = `${group}-${target.buildingId}`;

  return (
    <label
      className={`flex min-h-[64px] items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-150 focus-within:border-ink ${cardClass(locked, checked)}`}
    >
      <input
        type="radio"
        name={group}
        value={target.kind}
        checked={checked}
        disabled={locked}
        onChange={() => onSelect(target.kind)}
        aria-label={target.name}
        aria-describedby={detailId}
        className="sr-only"
      />
      <span className={locked ? 'opacity-40' : undefined}>
        <BuildingGlyph buildingId={target.buildingId} />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center justify-between gap-2">
          <span className={`text-base font-medium ${locked ? 'text-ink/40' : 'text-ink'}`}>{target.name}</span>
          {locked && <span className="text-meta text-ink/60">Plus</span>}
          {checked && !locked && <Check className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.5} aria-hidden="true" />}
        </span>
        <span id={detailId} className="block space-y-1">
          {levelName && <span className="block text-meta text-ink/70">{levelName}</span>}
          {progress !== null && (
            <span className="block h-px w-full bg-ink/10" aria-hidden="true">
              <span className="block h-px bg-ink" style={{ width: `${Math.round(progress * PERCENT)}%` }} />
            </span>
          )}
          {progressLine && <span className="block text-meta tabular-nums text-ink/60">{progressLine}</span>}
          {locked && <span className="sr-only">Disponible en Plus</span>}
        </span>
      </span>
    </label>
  );
}

/** Paso 1 del foco: elegir el edificio al que irán los minutos. */
export default function BuildTargetPicker({ choice, selected, onSelect }: BuildTargetPickerProps): ReactElement {
  const group = `build-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const anyLocked = choice.cards.some((c) => c.locked);

  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-heading font-semibold text-ink">¿Qué quieres construir?</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {choice.cards.map((card) => (
          <CardOption key={card.target.kind} card={card} group={group} checked={card.target.kind === selected} onSelect={onSelect} />
        ))}
      </div>
      {choice.needsDistrictChoice && (
        <p className="text-meta text-ink/70" aria-live="polite">
          {baseDistrictConfirmation(selected)}
        </p>
      )}
      {anyLocked && <LockedNote message={ALL_DISTRICTS_NOTE} />}
    </fieldset>
  );
}
