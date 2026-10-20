'use client';

import { useCallback, useEffect, useState } from 'react';
import { FROG_STATUS_LABELS, FROG_UPGRADE_MESSAGES, type Frog } from '@/lib/frogs';
import { logger } from '@/lib/logger';
import LockedNote from '@/components/frogs/LockedNote';
import { errorMessage, frogApi } from '@/components/frogs/frog-api';
import { META_CLASS, SECONDARY_BUTTON_CLASS, SECTION_TITLE_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

function formatFrogDate(date: string): string {
  return DATE_FORMAT.format(new Date(`${date}T00:00:00Z`));
}

export default function FrogHistory({ allowed }: { readonly allowed: boolean }): React.ReactElement {
  const [frogs, setFrogs] = useState<ReadonlyArray<Frog>>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async (before?: string): Promise<void> => {
    try {
      const page = await frogApi.history(before);
      setFrogs((prev) => (before ? [...prev, ...page.frogs] : page.frogs));
      setNextBefore(page.nextBefore);
    } catch (error) {
      logger.warn('Could not load frog history', { detail: errorMessage(error) });
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  return (
    <section aria-labelledby="frog-history-title" className={`${SHEET_CLASS} space-y-3`}>
      <h2 id="frog-history-title" className={SECTION_TITLE_CLASS}>
        Sapos anteriores
      </h2>
      {!allowed && <LockedNote message={FROG_UPGRADE_MESSAGES.history} />}
      {allowed && loaded && frogs.length === 0 && <p className={META_CLASS}>Aquí aparecerán tus sapos de otros días.</p>}
      {frogs.length > 0 && (
        <ul className="divide-y divide-ink/10">
          {frogs.map((frog) => (
            <li key={frog.id} className="py-2">
              <p className="text-sm">{frog.title}</p>
              <p className={META_CLASS}>
                {formatFrogDate(frog.date)} · {FROG_STATUS_LABELS[frog.status]}
              </p>
              {frog.feeling && <p className="font-reading text-sm text-ink/70">{frog.feeling}</p>}
            </li>
          ))}
        </ul>
      )}
      {nextBefore && (
        <button type="button" onClick={() => void load(nextBefore)} className={SECONDARY_BUTTON_CLASS}>
          Ver más
        </button>
      )}
    </section>
  );
}
