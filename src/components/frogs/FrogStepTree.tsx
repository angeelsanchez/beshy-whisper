'use client';

import { useState } from 'react';
import { Plus, Split, X } from 'lucide-react';
import { FROG_STEP_MAX, FROG_UPGRADE_MESSAGES, MAX_FROG_STEP_DEPTH, type Frog, type FrogStep } from '@/lib/frogs';
import HabitCheck from '@/components/HabitCheck';
import LockedNote from '@/components/frogs/LockedNote';
import FrogTemplateSuggestions from '@/components/frogs/FrogTemplateSuggestions';
import { errorMessage, frogApi } from '@/components/frogs/frog-api';
import { INPUT_CLASS } from '@/components/frogs/frog-styles';

interface FrogStepTreeProps {
  readonly frog: Frog;
  readonly canBranch: boolean;
  readonly canUseTemplates: boolean;
  readonly onChange: (frog: Frog) => void;
}

type Mutation = () => Promise<Frog>;

interface StepInputProps {
  readonly label: string;
  readonly onSubmit: (text: string) => Promise<void>;
  readonly onCancel?: () => void;
}

function StepInput({ label, onSubmit, onCancel }: StepInputProps): React.ReactElement {
  const [text, setText] = useState('');
  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!text.trim()) return;
    await onSubmit(text.trim());
    setText('');
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      <input
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={FROG_STEP_MAX}
        placeholder={label}
        className={INPUT_CLASS}
      />
      <button type="submit" aria-label="Añadir paso" disabled={!text.trim()} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-ink/10 disabled:opacity-40">
        <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      {onCancel && (
        <button type="button" aria-label="Cancelar" onClick={onCancel} className="flex h-11 w-11 flex-shrink-0 items-center justify-center">
          <X size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}

interface StepItemProps {
  readonly step: FrogStep;
  readonly canBranch: boolean;
  readonly run: (mutation: Mutation) => Promise<void>;
  readonly frogId: string;
}

function StepItem({ step, canBranch, run, frogId }: StepItemProps): React.ReactElement {
  const [adding, setAdding] = useState(false);
  const canSplit = canBranch && step.depth < MAX_FROG_STEP_DEPTH;
  return (
    <li className="space-y-1">
      <div className="flex items-center gap-2">
        <HabitCheck
          checked={step.done}
          onToggle={() => void run(() => frogApi.updateStep(frogId, step.id, { done: !step.done }))}
          checkedLabel={`Desmarcar ${step.text}`}
          uncheckedLabel={`Marcar ${step.text}`}
        />
        <span className={`min-w-0 flex-1 text-sm ${step.done ? 'text-ink/60 line-through' : ''}`}>{step.text}</span>
        {canSplit && (
          <button type="button" aria-label={`Dividir ${step.text}`} onClick={() => setAdding(true)} className="flex h-9 w-9 items-center justify-center text-ink/60 hover:text-ink">
            <Split size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
        <button type="button" aria-label={`Quitar ${step.text}`} onClick={() => void run(() => frogApi.removeStep(frogId, step.id))} className="flex h-9 w-9 items-center justify-center text-ink/60 hover:text-ink">
          <X size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      {(step.children.length > 0 || adding) && (
        <ul className="ml-4 space-y-1 border-l border-ink/10 pl-3">
          {step.children.map((child) => (
            <StepItem key={child.id} step={child} canBranch={canBranch} run={run} frogId={frogId} />
          ))}
          {adding && (
            <li>
              <StepInput
                label="Paso más pequeño"
                onSubmit={(text) => run(() => frogApi.addSteps(frogId, step.id, [text]))}
                onCancel={() => setAdding(false)}
              />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export default function FrogStepTree({ frog, canBranch, canUseTemplates, onChange }: FrogStepTreeProps): React.ReactElement {
  const [error, setError] = useState('');

  const run = async (mutation: Mutation): Promise<void> => {
    setError('');
    try {
      onChange(await mutation());
    } catch (mutationError) {
      setError(errorMessage(mutationError));
    }
  };

  if (!canBranch && frog.steps.length === 0) {
    return <LockedNote message={FROG_UPGRADE_MESSAGES.branching} />;
  }

  return (
    <div className="space-y-3">
      {frog.steps.length > 0 && (
        <ul className="space-y-1">
          {frog.steps.map((step) => (
            <StepItem key={step.id} step={step} canBranch={canBranch} run={run} frogId={frog.id} />
          ))}
        </ul>
      )}
      {canBranch && <StepInput label="Siguiente paso" onSubmit={(text) => run(() => frogApi.addSteps(frog.id, null, [text]))} />}
      {canBranch && frog.barrier && canUseTemplates && (
        <FrogTemplateSuggestions barrier={frog.barrier} onPick={(text) => run(() => frogApi.addSteps(frog.id, null, [text]))} />
      )}
      {canBranch && frog.barrier && !canUseTemplates && <LockedNote message={FROG_UPGRADE_MESSAGES.templates} />}
      {error && (
        <p role="alert" className="text-meta font-medium">
          {error}
        </p>
      )}
      {!canBranch && <LockedNote message={FROG_UPGRADE_MESSAGES.branching} />}
    </div>
  );
}
