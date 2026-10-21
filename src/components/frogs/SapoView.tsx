'use client';

import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import type { Frog } from '@/lib/frogs';
import FrogIcon from '@/components/frogs/FrogIcon';
import FrogCreateForm from '@/components/frogs/FrogCreateForm';
import FrogDetail from '@/components/frogs/FrogDetail';
import FrogReminderSettings from '@/components/frogs/FrogReminderSettings';
import FrogShareSection from '@/components/frogs/FrogShareSection';
import FrogWeeklyReview from '@/components/frogs/FrogWeeklyReview';
import FrogHistory from '@/components/frogs/FrogHistory';
import { errorMessage, frogApi, type FrogsOverview } from '@/components/frogs/frog-api';
import { META_CLASS, SECONDARY_BUTTON_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

function TomorrowFrog({ frog, onCreated }: { readonly frog: Frog | null; readonly onCreated: (frog: Frog) => void }): React.ReactElement {
  const [open, setOpen] = useState(false);
  if (frog) {
    return (
      <p className={META_CLASS}>
        Mañana: <span className="text-ink">{frog.title}</span> · empieza por «{frog.firstStep}»
      </p>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={SECONDARY_BUTTON_CLASS}>
        Preparar el sapo de mañana
      </button>
    );
  }
  return (
    <div className={SHEET_CLASS}>
      <FrogCreateForm forDate="tomorrow" onCreated={onCreated} withBarrier />
    </div>
  );
}

interface SapoViewProps {
  /** Dentro de la pestaña Sapo de Hoy: la página ya tiene su h1. */
  readonly embedded?: boolean;
}

export default function SapoView({ embedded = false }: SapoViewProps = {}): React.ReactElement {
  const [overview, setOverview] = useState<FrogsOverview | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setOverview(await frogApi.overview());
    } catch (error) {
      logger.warn('Could not load frogs', { detail: errorMessage(error) });
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const [reviewVersion, setReviewVersion] = useState(0);
  const setToday = (today: Frog | null): void => {
    setOverview((prev) => (prev ? { ...prev, today } : prev));
    setReviewVersion((version) => version + 1);
  };
  const setTomorrow = (tomorrow: Frog): void => setOverview((prev) => (prev ? { ...prev, tomorrow } : prev));

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        {embedded ? (
          <h2 className="flex items-center gap-2 text-heading font-semibold">
            <FrogIcon size={20} />
            Sapo
          </h2>
        ) : (
          <h1 className="flex items-center gap-2 text-title font-semibold">
            <FrogIcon size={24} />
            Sapo
          </h1>
        )}
        <p className="text-sm text-ink/70">
          La tarea que más evitas, primero. Empieza por un paso de dos minutos: con eso ya cuenta.
        </p>
      </header>

      {failed && <p role="alert" className="text-meta font-medium">No se pudo cargar tu sapo. Inténtalo de nuevo.</p>}

      {overview && (
        <>
          {overview.today ? (
            <FrogDetail frog={overview.today} features={overview.features} onChange={setToday} onDeleted={() => setToday(null)} />
          ) : (
            <div className={SHEET_CLASS}>
              <FrogCreateForm onCreated={setToday} withBarrier />
            </div>
          )}
          <TomorrowFrog frog={overview.tomorrow} onCreated={setTomorrow} />
          <FrogReminderSettings allowed={overview.features.reminder} />
          <FrogShareSection />
          <FrogWeeklyReview allowed={overview.features.review} refreshKey={reviewVersion} />
          <FrogHistory allowed={overview.features.history} />
        </>
      )}
    </div>
  );
}
