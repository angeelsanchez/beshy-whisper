'use client';

import type { InitiativeListItem } from '@/types/initiative';
import InitiativeEmptyState from './InitiativeEmptyState';

interface InitiativeDiscoverListProps {
  readonly initiatives: ReadonlyArray<InitiativeListItem>;
  readonly joining: string | null;
  readonly onJoin: (initiativeId: string) => void;
}

function DiscoverItem({
  initiative,
  joining,
  onJoin,
}: {
  readonly initiative: InitiativeListItem;
  readonly joining: string | null;
  readonly onJoin: (id: string) => void;
}): React.ReactElement {
  const isJoining = joining === initiative.id;
  const isFull = initiative.max_participants !== null && initiative.participant_count >= initiative.max_participants;
  const peopleLabel = initiative.participant_count === 1 ? 'persona' : 'personas';

  return (
    <li className="flex items-start gap-3 py-3 border-b border-ink/10">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-ink">{initiative.name}</p>
        <p className="text-sm mt-0.5 line-clamp-2 text-ink/70">{initiative.description}</p>
        <p className="mt-1 text-meta tabular-nums text-ink/60">
          {initiative.participant_count} {peopleLabel}
          {initiative.tracking_type !== 'binary' && initiative.target_value !== null && initiative.unit &&
            ` · ${initiative.target_value} ${initiative.unit}/día`}
          {initiative.community_streak > 0 && ` · Racha: ${initiative.community_streak} días`}
        </p>
      </div>

      <button
        onClick={() => onJoin(initiative.id)}
        disabled={isJoining || isFull}
        className="px-3 py-1.5 rounded-lg text-sm font-medium shrink-0 transition-opacity bg-ink text-canvas active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isFull ? 'Lleno' : isJoining ? 'Uniendo...' : 'Unirse'}
      </button>
    </li>
  );
}

export default function InitiativeDiscoverList({
  initiatives,
  joining,
  onJoin,
}: InitiativeDiscoverListProps): React.ReactElement {
  if (initiatives.length === 0) {
    return <InitiativeEmptyState type="discover" />;
  }

  return (
    <ul>
      {initiatives.map(initiative => (
        <DiscoverItem
          key={initiative.id}
          initiative={initiative}
          joining={joining}
          onJoin={onJoin}
        />
      ))}
    </ul>
  );
}
