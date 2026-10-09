'use client';

import { useFollowStatus } from '@/hooks/useFollowStatus';

interface FollowButtonProps {
  targetUserId: string;
  compact?: boolean;
}

export default function FollowButton({ targetUserId, compact = false }: FollowButtonProps) {
  const { isFollowing, loading, toggling, toggleFollow, isSelf } = useFollowStatus(targetUserId);

  if (isSelf || loading) return null;

  return (
    <button
      onClick={toggleFollow}
      disabled={toggling}
      className={`font-medium rounded-full transition-colors duration-200 ${
        compact ? 'px-3 py-1 text-meta' : 'px-4 py-2 text-sm'
      } ${
        toggling ? 'opacity-60 cursor-not-allowed' : 'active:opacity-60'
      } ${
        isFollowing
          ? 'border border-ink text-ink'
          : 'bg-ink text-canvas'
      }`}
      aria-label={isFollowing ? 'Dejar de seguir' : 'Seguir'}
    >
      {toggling ? '...' : isFollowing ? 'Siguiendo' : 'Seguir'}
    </button>
  );
}
