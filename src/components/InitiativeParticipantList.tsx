'use client';

import { Check } from 'lucide-react';
import type { InitiativeParticipant } from '@/types/initiative';

interface InitiativeParticipantListProps {
  readonly participants: ReadonlyArray<InitiativeParticipant>;
  readonly maxVisible?: number;
}

function AvatarBubble({
  participant,
}: {
  readonly participant: InitiativeParticipant;
}): React.ReactElement {
  const checked = participant.checked_in_today;
  const initial = (participant.alias ?? participant.name ?? '?')[0]?.toUpperCase() ?? '?';

  return (
    <div
      role="listitem"
      className="flex flex-col items-center gap-0.5 flex-shrink-0"
      aria-label={`${participant.alias ?? participant.name ?? 'Usuario'}: ${checked ? 'completado' : 'pendiente'}`}
    >
      <div className={`w-9 h-9 rounded-full border overflow-hidden grayscale ${checked ? 'border-ink' : 'border-ink/10 opacity-60'}`}>
        {participant.profile_photo_url ? (
          <img
            src={participant.profile_photo_url}
            alt=""
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs font-medium bg-ink/5 text-ink">
            {initial}
          </div>
        )}
      </div>
      {checked ? (
        <Check className="w-3 h-3 text-ink" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <span className="w-3 h-3 flex items-center justify-center text-ink/60" aria-hidden="true">·</span>
      )}
    </div>
  );
}

export default function InitiativeParticipantList({
  participants,
  maxVisible = 8,
}: InitiativeParticipantListProps): React.ReactElement {
  const visible = participants.slice(0, maxVisible);
  const overflow = participants.length - maxVisible;

  if (participants.length === 0) {
    return <p className="text-meta text-ink/60">Aún no hay participantes</p>;
  }

  return (
    <div className="flex items-start gap-2 overflow-x-auto pb-1 scrollbar-hide" role="list" aria-label="Participantes">
      {visible.map(p => (
        <AvatarBubble key={p.user_id} participant={p} />
      ))}
      {overflow > 0 && (
        <div role="listitem" className="flex flex-col items-center gap-0.5 flex-shrink-0">
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-meta tabular-nums bg-ink/5 text-ink/70">
            +{overflow}
          </div>
        </div>
      )}
    </div>
  );
}
