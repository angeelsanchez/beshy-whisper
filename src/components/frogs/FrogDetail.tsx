'use client';

import { useEffect, useRef, useState } from 'react';
import type { FrogBarrier } from '@/data/frog-templates';
import { FIRST_STEP_MINUTES, type Frog, type FrogAction, type FrogFeatures } from '@/lib/frogs';
import HabitCheck from '@/components/HabitCheck';
import BarrierPicker from '@/components/frogs/BarrierPicker';
import FirstStepNote from '@/components/frogs/FirstStepNote';
import FrogStepTree from '@/components/frogs/FrogStepTree';
import FrogFeelingForm from '@/components/frogs/FrogFeelingForm';
import FirstStepTimer from '@/components/frogs/FirstStepTimer';
import { revealAndFocus } from '@/utils/scroll-helpers';
import { errorMessage, frogApi, type UpdateFrogPayload } from '@/components/frogs/frog-api';
import { META_CLASS, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

interface FrogDetailProps {
  readonly frog: Frog;
  readonly features: FrogFeatures;
  readonly onChange: (frog: Frog) => void;
  readonly onDeleted: () => void;
}

export default function FrogDetail({ frog, features, onChange, onDeleted }: FrogDetailProps): React.ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const eatenRef = useRef<HTMLParagraphElement>(null);
  const previousStatus = useRef(frog.status);

  useEffect(() => {
    if (previousStatus.current !== 'done' && frog.status === 'done') revealAndFocus(eatenRef.current);
    previousStatus.current = frog.status;
  }, [frog.status]);

  const update = async (payload: UpdateFrogPayload): Promise<void> => {
    setBusy(true);
    setError('');
    try {
      onChange(await frogApi.update(frog.id, payload));
    } catch (updateError) {
      setError(errorMessage(updateError));
    } finally {
      setBusy(false);
    }
  };

  const act = (action: FrogAction): Promise<void> => update({ action });

  const remove = async (): Promise<void> => {
    setBusy(true);
    try {
      await frogApi.remove(frog.id);
      onDeleted();
    } catch (removeError) {
      setError(errorMessage(removeError));
      setBusy(false);
    }
  };

  const isDone = frog.status === 'done';

  return (
    <article className={`${SHEET_CLASS} space-y-5`}>
      {isDone && (
        <p ref={eatenRef} tabIndex={-1} className="text-sm font-medium focus:outline-none">
          Sapo comido.
        </p>
      )}
      <p className="font-reading text-reading">{frog.title}</p>

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <HabitCheck
            checked={frog.status !== 'pending'}
            onToggle={() => void act(frog.status === 'pending' ? 'first_step_done' : 'undo_first_step')}
            disabled={busy || frog.status === 'done'}
            checkedLabel="Desmarcar primer paso"
            uncheckedLabel="Marcar primer paso como hecho"
          />
          <p className="min-w-0 flex-1 text-sm">
            {frog.firstStep} <span className={META_CLASS}>· {FIRST_STEP_MINUTES} min</span>
          </p>
        </div>
        {!isDone && <FirstStepNote status={frog.status} />}
        {frog.status === 'pending' && <FirstStepTimer disabled={busy} onStepDone={() => void act('first_step_done')} />}
      </div>

      {isDone ? (
        frog.steps.length > 0 && (
          <details className="space-y-2">
            <summary className="min-h-[44px] cursor-pointer text-meta text-ink/70">Ver pasos</summary>
            <FrogStepTree frog={frog} canBranch={features.branching} canUseTemplates={features.templates} onChange={onChange} />
          </details>
        )
      ) : (
        <>
          <BarrierPicker value={frog.barrier} onChange={(barrier: FrogBarrier | null) => void update({ barrier })} disabled={busy} />
          <section aria-label="Pasos" className="space-y-2">
            <h3 className="text-sm font-medium">Trocéalo</h3>
            <FrogStepTree frog={frog} canBranch={features.branching} canUseTemplates={features.templates} onChange={onChange} />
          </section>
        </>
      )}

      {isDone ? (
        <div className="space-y-3 border-t border-ink/10 pt-4">
          <FrogFeelingForm frog={frog} onChange={onChange} />
          <button type="button" onClick={() => void act('reopen')} disabled={busy} className={SECONDARY_BUTTON_CLASS}>
            Reabrir sapo
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => void act('done')} disabled={busy} className={PRIMARY_BUTTON_CLASS}>
          Me lo he comido
        </button>
      )}

      {error && (
        <p role="alert" className="text-meta font-medium">
          {error}
        </p>
      )}

      <div className="border-t border-ink/10 pt-2">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-meta">¿Quitar este sapo y sus pasos?</span>
            <button type="button" onClick={() => void remove()} disabled={busy} className="min-h-[44px] rounded-full border border-ink px-4 text-meta font-medium">
              Quitar
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className={SECONDARY_BUTTON_CLASS}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className={SECONDARY_BUTTON_CLASS}>
            Quitar sapo
          </button>
        )}
      </div>
    </article>
  );
}
