'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { logger } from '@/lib/logger';
import type { Frog } from '@/lib/frogs';
import HabitCheck from '@/components/HabitCheck';
import FrogIcon from '@/components/frogs/FrogIcon';
import FrogCreateForm from '@/components/frogs/FrogCreateForm';
import FirstStepNote from '@/components/frogs/FirstStepNote';
import FirstStepTimer from '@/components/frogs/FirstStepTimer';
import { errorMessage, frogApi } from '@/components/frogs/frog-api';
import { META_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

type LoadState = 'loading' | 'ready' | 'error';

/** Tarjeta compacta del sapo de hoy para la pestaña «Hoy» de hábitos. */
export default function FrogTodayCard(): React.ReactElement | null {
  const [state, setState] = useState<LoadState>('loading');
  const [frog, setFrog] = useState<Frog | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (): Promise<void> => {
    try {
      const overview = await frogApi.overview();
      setFrog(overview.today);
      setState('ready');
    } catch (loadError) {
      logger.warn('Could not load today frog', { detail: errorMessage(loadError) });
      setState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state !== 'ready') return null;

  const toggleFirstStep = async (current: Frog): Promise<void> => {
    setSaving(true);
    setError('');
    try {
      const action = current.status === 'pending' ? 'first_step_done' : 'undo_first_step';
      setFrog(await frogApi.update(current.id, { action }));
    } catch (toggleError) {
      setError(errorMessage(toggleError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Tu sapo de hoy" className={SHEET_CLASS}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <FrogIcon size={18} />
          Tu sapo de hoy
        </h2>
        <Link href="/sapo" className="inline-flex min-h-[44px] items-center text-meta text-ink/70 underline-offset-4 hover:text-ink">
          {frog ? 'Trocear' : 'Más'}
        </Link>
      </div>
      {frog ? (
        <div className="space-y-2">
          <p className="font-reading text-reading">{frog.title}</p>
          <div className="flex items-center gap-2">
            <HabitCheck
              checked={frog.status !== 'pending'}
              onToggle={() => void toggleFirstStep(frog)}
              disabled={saving || frog.status === 'done'}
              checkedLabel="Desmarcar primer paso"
              uncheckedLabel="Marcar primer paso como hecho"
            />
            <p className="min-w-0 flex-1 text-sm">
              {frog.firstStep} <span className={META_CLASS}>· 2 min</span>
            </p>
          </div>
          <FirstStepNote status={frog.status} />
          {frog.status === 'pending' && <FirstStepTimer disabled={saving} onStepDone={() => void toggleFirstStep(frog)} />}
          {error && <p role="alert" className="text-meta font-medium">{error}</p>}
        </div>
      ) : (
        <FrogCreateForm onCreated={setFrog} />
      )}
    </section>
  );
}
