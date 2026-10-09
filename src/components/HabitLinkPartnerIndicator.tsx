'use client';

import { Check } from 'lucide-react';
import type { HabitLink } from '@/hooks/useHabitLinks';

interface HabitLinkPartnerIndicatorProps {
  readonly link: HabitLink;
  readonly currentUserId: string;
}

export default function HabitLinkPartnerIndicator({
  link,
  currentUserId,
}: HabitLinkPartnerIndicatorProps): React.ReactElement {
  const isRequester = link.requester_id === currentUserId;
  const partner = isRequester ? link.responder : link.requester;
  const partnerName = partner.name || partner.alias;
  const completedToday = link.partner_completed_today;

  return (
    <div className="flex items-center gap-2 py-1.5 text-meta text-ink/70">
      <span className="truncate flex-1 min-w-0">{partnerName}</span>
      {completedToday ? (
        <span className="flex items-center gap-1 flex-shrink-0 text-ink">
          <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
          Hoy
        </span>
      ) : (
        <span className="flex-shrink-0 text-ink/70">Pendiente</span>
      )}
    </div>
  );
}
