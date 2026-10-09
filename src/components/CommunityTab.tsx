'use client';

import { useState, useCallback } from 'react';
import { useInitiatives } from '@/hooks/useInitiatives';
import InitiativeCard from './InitiativeCard';
import InitiativeDiscoverList from './InitiativeDiscoverList';
import InitiativeEmptyState from './InitiativeEmptyState';

export default function CommunityTab(): React.ReactElement {
  const {
    joinedInitiatives,
    availableInitiatives,
    loading,
    join,
  } = useInitiatives();

  const [joining, setJoining] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const subtextColor = 'text-ink/60';

  const showToastMsg = useCallback((message: string) => {
    setToastMessage(message);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  }, []);

  const handleJoin = useCallback(async (initiativeId: string) => {
    setJoining(initiativeId);
    const success = await join(initiativeId);
    setJoining(null);
    if (success) {
      showToastMsg('Te has unido a la iniciativa');
    }
  }, [join, showToastMsg]);

  if (loading) {
    return (
      <div className={`text-center py-12 text-sm ${subtextColor}`}>
        Cargando iniciativas...
      </div>
    );
  }

  const hasJoined = joinedInitiatives.length > 0;
  const hasAvailable = availableInitiatives.length > 0;

  if (!hasJoined && !hasAvailable) {
    return <InitiativeEmptyState type="all" />;
  }

  return (
    <>
      <div className="space-y-6">
        {hasJoined && (
          <section>
            <h2 className="text-heading font-semibold mb-2 text-ink">
              Mis iniciativas
            </h2>
            <div className="space-y-2">
              {joinedInitiatives.map(initiative => (
                <InitiativeCard
                  key={initiative.id}
                  initiative={initiative}
                />
              ))}
            </div>
          </section>
        )}

        {!hasJoined && hasAvailable && (
          <InitiativeEmptyState type="joined" />
        )}

        {hasAvailable && (
          <section>
            <h2 className="text-heading font-semibold mb-2 text-ink">
              Descubrir
            </h2>
            <InitiativeDiscoverList
              initiatives={availableInitiatives}
              joining={joining}
              onJoin={handleJoin}
            />
          </section>
        )}
      </div>

      {showToast && (
        <div
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bg-ink text-canvas px-6 py-3 rounded-lg text-sm z-[70]"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}
