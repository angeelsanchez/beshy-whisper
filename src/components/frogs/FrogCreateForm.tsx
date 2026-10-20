'use client';

import { useId, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import type { FrogBarrier } from '@/data/frog-templates';
import { FROG_STEP_MAX, FROG_TITLE_MAX, FIRST_STEP_MINUTES, type Frog } from '@/lib/frogs';
import { errorMessage, frogApi } from '@/components/frogs/frog-api';
import BarrierPicker from '@/components/frogs/BarrierPicker';
import { INPUT_CLASS, META_CLASS, PRIMARY_BUTTON_CLASS } from '@/components/frogs/frog-styles';

interface FrogCreateFormProps {
  readonly onCreated: (frog: Frog) => void;
  readonly forDate?: 'today' | 'tomorrow';
  readonly withBarrier?: boolean;
}

const TITLE_LABEL: Readonly<Record<'today' | 'tomorrow', string>> = {
  today: '¿Cuál es tu sapo hoy?',
  tomorrow: '¿Cuál será tu sapo mañana?',
};

export default function FrogCreateForm({ onCreated, forDate = 'today', withBarrier = false }: FrogCreateFormProps): React.ReactElement {
  const titleId = useId();
  const stepId = useId();
  const [title, setTitle] = useState('');
  const [firstStep, setFirstStep] = useState('');
  const [barrier, setBarrier] = useState<FrogBarrier | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = title.trim().length > 0 && firstStep.trim().length > 0 && !saving;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError('');
    try {
      onCreated(await frogApi.create({ title: title.trim(), firstStep: firstStep.trim(), barrier, forDate }));
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label htmlFor={titleId} className="block text-sm font-medium">
        {TITLE_LABEL[forDate]}
      </label>
      <input
        id={titleId}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={FROG_TITLE_MAX}
        placeholder="La tarea que más te cuesta empezar"
        className={INPUT_CLASS}
      />
      {title.trim().length > 0 && (
        <>
          <label htmlFor={stepId} className="block text-sm font-medium">
            Primer paso de {FIRST_STEP_MINUTES} minutos
          </label>
          <input
            id={stepId}
            value={firstStep}
            onChange={(e) => setFirstStep(e.target.value)}
            maxLength={FROG_STEP_MAX}
            placeholder="Abre el documento y escribe el título"
            className={INPUT_CLASS}
          />
          <p className={META_CLASS}>Algo tan pequeño que puedas hacerlo ahora mismo.</p>
          {withBarrier && <BarrierPicker value={barrier} onChange={setBarrier} />}
        </>
      )}
      {error && (
        <p role="alert" className="flex items-center gap-2 text-meta font-medium">
          <CircleAlert size={14} strokeWidth={1.5} aria-hidden="true" />
          {error}
        </p>
      )}
      <button type="submit" disabled={!canSubmit} className={PRIMARY_BUTTON_CLASS}>
        {saving ? 'Guardando…' : 'Nombrar sapo'}
      </button>
    </form>
  );
}
