'use client';

import { useCallback, useEffect, useState } from 'react';
import { FROG_UPGRADE_MESSAGES, PARTNER_STATUS_LABELS } from '@/lib/frogs';
import type { ShareView } from '@/lib/frog-share';
import { logger } from '@/lib/logger';
import LockedNote from '@/components/frogs/LockedNote';
import { errorMessage, frogApi, type ShareOverviewResponse } from '@/components/frogs/frog-api';
import { META_CLASS, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, SECTION_TITLE_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

type Run = (operation: () => Promise<unknown>) => Promise<void>;

function ActiveShare({ share, run }: { readonly share: ShareView; readonly run: Run }): React.ReactElement {
  if (!share.active) {
    return <p className={META_CLASS}>En pausa: el sapo compartido vuelve cuando quien lo creó tenga Pro.</p>;
  }
  const partnerFrog = share.partnerFrog;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <span className="font-medium">{share.partner.name}</span>: {partnerFrog ? PARTNER_STATUS_LABELS[partnerFrog.status] : PARTNER_STATUS_LABELS.none}
      </p>
      {partnerFrog?.title && <p className="font-reading text-reading">{partnerFrog.title}</p>}
      <label className="flex min-h-[44px] items-center gap-2 text-meta text-ink/70">
        <input
          type="checkbox"
          checked={share.mySharesContent}
          onChange={(e) => void run(() => frogApi.updateShare({ sharesContent: e.target.checked }))}
          className="h-4 w-4 accent-current"
        />
        Mostrar el título de mi sapo a {share.partner.name}
      </label>
    </div>
  );
}

function ShareBody({ overview, run }: { readonly overview: ShareOverviewResponse; readonly run: Run }): React.ReactElement {
  const { share, candidates, canInvite } = overview;
  if (!share) {
    if (!canInvite) return <LockedNote message={FROG_UPGRADE_MESSAGES.share} />;
    if (candidates.length === 0) return <p className={META_CLASS}>Necesitas un partner de hábito para compartir tu sapo.</p>;
    return (
      <ul className="flex flex-wrap gap-2">
        {candidates.map((candidate) => (
          <li key={candidate.id}>
            <button type="button" onClick={() => void run(() => frogApi.invite(candidate.id))} className="min-h-[44px] rounded-full border border-ink/10 px-4 text-meta">
              Compartir con {candidate.name}
            </button>
          </li>
        ))}
      </ul>
    );
  }
  if (share.status === 'pending' && share.role === 'partner') {
    return (
      <div className="space-y-2">
        <p className="text-sm">{share.partner.name} quiere compartir el sapo contigo. Solo veréis el estado del otro, no el contenido.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void run(() => frogApi.updateShare({ action: 'accept' }))} className={PRIMARY_BUTTON_CLASS}>
            Aceptar
          </button>
          <button type="button" onClick={() => void run(() => frogApi.endShare())} className={SECONDARY_BUTTON_CLASS}>
            Rechazar
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {share.status === 'pending' ? (
        <p className={META_CLASS}>Esperando a que {share.partner.name} acepte.</p>
      ) : (
        <ActiveShare share={share} run={run} />
      )}
      <button type="button" onClick={() => void run(() => frogApi.endShare())} className={SECONDARY_BUTTON_CLASS}>
        Dejar de compartir
      </button>
    </div>
  );
}

export default function FrogShareSection(): React.ReactElement {
  const [overview, setOverview] = useState<ShareOverviewResponse | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (): Promise<void> => {
    try {
      setOverview(await frogApi.share());
    } catch (loadError) {
      logger.warn('Could not load frog share', { detail: errorMessage(loadError) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run: Run = async (operation) => {
    setError('');
    try {
      await operation();
      await load();
    } catch (operationError) {
      setError(errorMessage(operationError));
    }
  };

  return (
    <section aria-labelledby="frog-share-title" className={`${SHEET_CLASS} space-y-3`}>
      <h2 id="frog-share-title" className={SECTION_TITLE_CLASS}>
        Sapo compartido
      </h2>
      <p className={META_CLASS}>Con un partner de hábito: cada uno ve si el otro tiene el sapo pendiente, con el primer paso o hecho.</p>
      {overview && <ShareBody overview={overview} run={run} />}
      {error && (
        <p role="alert" className="text-meta font-medium">
          {error}
        </p>
      )}
    </section>
  );
}
