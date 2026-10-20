'use client';

import { useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useInitiatives } from '@/hooks/useInitiatives';
import InitiativeCard from './InitiativeCard';
import InitiativeDiscoverList from './InitiativeDiscoverList';
import InitiativeEmptyState from './InitiativeEmptyState';
import InitiativeCreateSheet from './InitiativeCreateSheet';
import InitiativeProGateSheet from './InitiativeProGateSheet';

interface CreateInitiativeButtonProps {
  readonly isPro: boolean;
  readonly onClick: () => void;
}

function CreateInitiativeButton({ isPro, onClick }: CreateInitiativeButtonProps): React.ReactElement {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-ink px-4 py-2 text-sm font-medium text-ink transition-opacity active:opacity-60"
      >
        <Plus className="h-4 w-4" strokeWidth={1.5} />
        Crear iniciativa
        {!isPro && <span className="text-meta font-normal text-ink/60">Pro</span>}
      </button>
    </div>
  );
}

export default function CommunityTab(): React.ReactElement {
  const {
    joinedInitiatives,
    availableInitiatives,
    loading,
    join,
  } = useInitiatives();

  const { session } = useAuthSession();
  const isAdmin = session?.user?.role === 'admin';
  const canCreate = isAdmin || session?.user?.plan === 'pro' || session?.user?.isFounder === true;

  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const subtextColor = 'text-ink/70';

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

  return (
    <>
      <div className="space-y-6">
        <CreateInitiativeButton isPro={canCreate} onClick={() => setShowCreateSheet(true)} />

        {!hasJoined && !hasAvailable && <InitiativeEmptyState type="all" />}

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

      {showCreateSheet && (canCreate
        ? <InitiativeCreateSheet isAdmin={isAdmin} onClose={() => setShowCreateSheet(false)} />
        : <InitiativeProGateSheet onClose={() => setShowCreateSheet(false)} />)}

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
