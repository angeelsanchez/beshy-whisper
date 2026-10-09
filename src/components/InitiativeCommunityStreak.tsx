'use client';

interface InitiativeCommunityStreakProps {
  readonly streak: number;
}

function getFireDisplay(streak: number): { fires: string; sizeClass: string } {
  if (streak >= 14) return { fires: '\uD83D\uDD25\uD83D\uDD25\uD83D\uDD25', sizeClass: 'text-xl' };
  if (streak >= 7) return { fires: '\uD83D\uDD25\uD83D\uDD25', sizeClass: 'text-lg' };
  return { fires: '\uD83D\uDD25', sizeClass: 'text-base' };
}

export default function InitiativeCommunityStreak({
  streak,
}: InitiativeCommunityStreakProps): React.ReactElement | null {
  if (streak <= 0) return null;

  const { fires, sizeClass } = getFireDisplay(streak);
  const textColor = 'text-ink';
  const subtextColor = 'text-ink/60';
  const bgColor = 'bg-ink/5';

  return (
    <div
      className={`flex items-center gap-2 px-3 py-2 rounded-xl ${bgColor}`}
      role="status"
      aria-label={`Racha comunitaria de ${streak} días`}
    >
      <span className={sizeClass} aria-hidden="true">{fires}</span>
      <div className="flex flex-col">
        <span className={`text-sm font-semibold tabular-nums ${textColor}`}>
          {streak} {streak === 1 ? 'día' : 'días'}
        </span>
        <span className={`text-[11px] ${subtextColor}`}>
          Racha comunitaria
        </span>
      </div>
    </div>
  );
}
