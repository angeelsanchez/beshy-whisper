import { useState, useEffect } from 'react';
import { CircleAlert, Repeat2 } from 'lucide-react';
import { formatLikeCount } from '@/utils/format-utils';
import { useAuthSession } from '@/hooks/useAuthSession';
import { isTemporaryEntryId } from '@/utils/entry-ids';

interface RepostButtonProps {
  readonly entryId: string;
  readonly initialRepostCount?: number;
  readonly initialReposted?: boolean;
  readonly isDay?: boolean;
  readonly className?: string;
  readonly showCount?: boolean;
}

export default function RepostButton({
  entryId,
  initialRepostCount = 0,
  initialReposted = false,
  className = '',
  showCount = true,
}: RepostButtonProps) {
  const { isAuthenticated } = useAuthSession();
  const [isReposted, setIsReposted] = useState(initialReposted);
  const [repostCount, setRepostCount] = useState(initialRepostCount);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasInitialized, setHasInitialized] = useState(false);

  useEffect(() => {
    // An optimistic entry has no row yet: its status is fetched once the real id arrives.
    if (!isAuthenticated || !entryId || hasInitialized || isTemporaryEntryId(entryId)) return;

    const fetchRepostStatus = async () => {
      try {
        const response = await fetch(`/api/reposts/status?entryId=${entryId}`);

        if (!response.ok) {
          throw new Error('Failed to fetch repost status');
        }

        const data = await response.json();
        setIsReposted(data.reposted);
        setRepostCount(data.count);
        setHasInitialized(true);
      } catch {
        setHasInitialized(true);
      }
    };

    fetchRepostStatus();
  }, [entryId, isAuthenticated, hasInitialized]);

  useEffect(() => {
    if (hasInitialized) return;

    setIsReposted(initialReposted);
    setRepostCount(initialRepostCount);
  }, [initialReposted, initialRepostCount, hasInitialized]);

  const handleToggleRepost = async () => {
    if (!isAuthenticated) {
      setError('Inicia sesión para repostear');
      setTimeout(() => setError(null), 3000);
      return;
    }

    if (!entryId) {
      setError('ID de entrada inválido');
      return;
    }

    if (isTemporaryEntryId(entryId)) {
      setError('Este post aún se está guardando, espera un momento');
      setTimeout(() => setError(null), 3000);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/reposts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entryId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to toggle repost');
      }

      const data = await response.json();
      setIsReposted(data.reposted);
      setRepostCount(prevCount => data.reposted ? prevCount + 1 : Math.max(0, prevCount - 1));
    } catch {
      setError('Error al procesar el repost');
      setTimeout(() => setError(null), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  const label = isReposted ? 'Quitar repost' : 'Repostear';

  return (
    <div className={`flex flex-col ${className}`}>
      <button
        onClick={handleToggleRepost}
        disabled={isLoading || !isAuthenticated}
        className={`flex items-center gap-1.5 py-2 transition-opacity duration-150 active:opacity-60 ${
          isReposted ? 'text-ink' : 'text-ink/70'
        } ${isAuthenticated ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
        aria-label={label}
        aria-pressed={isReposted}
        title={isAuthenticated ? label : 'Inicia sesión para repostear'}
      >
        <Repeat2
          size={18}
          strokeWidth={isReposted ? 2 : 1.5}
          aria-hidden="true"
        />
        {showCount && (
          <span className="text-meta tabular-nums">
            {formatLikeCount(repostCount)}
          </span>
        )}
      </button>

      {error && (
        <span role="alert" className="mt-1 flex items-center gap-1 text-meta font-medium text-ink">
          <CircleAlert size={14} strokeWidth={1.5} aria-hidden="true" />
          {error}
        </span>
      )}
    </div>
  );
}
