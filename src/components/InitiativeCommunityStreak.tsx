'use client';

interface InitiativeCommunityStreakProps {
  readonly streak: number;
}

export default function InitiativeCommunityStreak({
  streak,
}: InitiativeCommunityStreakProps): React.ReactElement | null {
  if (streak <= 0) return null;

  return (
    <p
      className="text-sm tabular-nums text-ink/70"
      role="status"
      aria-label={`Racha comunitaria de ${streak} días`}
    >
      Racha comunitaria: {streak} {streak === 1 ? 'día' : 'días'}
    </p>
  );
}
