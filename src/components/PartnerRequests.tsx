'use client';

import { useHabitLinks } from '@/hooks/useHabitLinks';
import HabitLinkPendingList from '@/components/HabitLinkPendingList';
import UpgradePrompt from '@/components/UpgradePrompt';

/** Invitaciones de partner pendientes (recibidas y enviadas) en la pestaña Hábitos de Hoy. */
export default function PartnerRequests(): React.ReactElement {
  const { pendingReceived, pendingSent, respondToLink, deleteLink, upgradeMessage, dismissUpgrade } = useHabitLinks();

  return (
    <>
      <HabitLinkPendingList
        pendingReceived={pendingReceived}
        pendingSent={pendingSent}
        onRespond={async (linkId, action) => (await respondToLink(linkId, action)) === 'ok'}
        onCancel={deleteLink}
      />
      <UpgradePrompt open={upgradeMessage !== null} onClose={dismissUpgrade} message={upgradeMessage ?? undefined} />
    </>
  );
}
