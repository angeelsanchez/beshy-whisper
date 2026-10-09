'use client';

import { useFollowCounts } from '@/hooks/useFollowCounts';

interface FollowCountsProps {
  userId: string;
  onFollowersClick?: () => void;
  onFollowingClick?: () => void;
}

export default function FollowCounts({ userId, onFollowersClick, onFollowingClick }: FollowCountsProps) {
  const { followersCount, followingCount, loading } = useFollowCounts(userId);

  if (loading) {
    return (
      <div className="flex gap-2 text-meta text-ink/70">
        <span>-- Seguidores</span>
        <span aria-hidden="true">·</span>
        <span>-- Siguiendo</span>
      </div>
    );
  }

  return (
    <div className="flex gap-2 text-meta">
      <button
        onClick={onFollowersClick}
        className="transition-opacity active:opacity-60"
        aria-label={`${followersCount} seguidores`}
      >
        <span className="text-ink tabular-nums">{followersCount}</span>{' '}
        <span>Seguidores</span>
      </button>
      <span aria-hidden="true">·</span>
      <button
        onClick={onFollowingClick}
        className="transition-opacity active:opacity-60"
        aria-label={`Siguiendo a ${followingCount}`}
      >
        <span className="text-ink tabular-nums">{followingCount}</span>{' '}
        <span>Siguiendo</span>
      </button>
    </div>
  );
}
