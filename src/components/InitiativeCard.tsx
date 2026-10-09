'use client';

import { useRouter } from 'next/navigation';
import type { InitiativeListItem } from '@/types/initiative';

interface InitiativeCardProps {
  readonly initiative: InitiativeListItem;
}

export default function InitiativeCard({
  initiative,
}: InitiativeCardProps): React.ReactElement {
  const router = useRouter();
  const rate = initiative.today_completion_rate;
  const peopleLabel = initiative.participant_count === 1 ? 'persona' : 'personas';

  return (
    <button
      onClick={() => router.push(`/initiatives/${initiative.id}`)}
      className="w-full py-3 text-left border-b border-ink/10 transition-opacity active:opacity-60"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium truncate text-ink">{initiative.name}</span>
        <span className="text-meta tabular-nums shrink-0 text-ink/60">
          {initiative.today_completed ? 'Hoy completada · ' : ''}
          {rate}%
        </span>
      </div>

      <div className="mt-2 h-1 rounded-full overflow-hidden bg-ink/10">
        <div
          className="h-full rounded-full bg-ink transition-[width] duration-200"
          style={{ width: `${Math.min(rate, 100)}%` }}
        />
      </div>

      <p className="mt-1.5 text-meta tabular-nums text-ink/60">
        {initiative.participant_count} {peopleLabel}
        {initiative.community_streak > 0 && ` · Racha: ${initiative.community_streak} días`}
      </p>
    </button>
  );
}
