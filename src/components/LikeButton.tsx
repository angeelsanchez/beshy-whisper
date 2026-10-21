import { useState, useEffect } from 'react';
import { CircleAlert, Heart } from 'lucide-react';
import { formatLikeCount } from '@/utils/format-utils';
import { useAuthSession } from '@/hooks/useAuthSession';
import { isTemporaryEntryId } from '@/utils/entry-ids';
import { logger } from '@/lib/logger';

interface LikeButtonProps {
  entryId: string;
  initialLikeCount?: number;
  initialLiked?: boolean;
  isDay?: boolean;
  className?: string;
  showCount?: boolean;
}

export default function LikeButton({
  entryId,
  initialLikeCount = 0,
  initialLiked = false,
  className = '',
  showCount = true
}: LikeButtonProps) {
  const { isAuthenticated } = useAuthSession();
  const [isLiked, setIsLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasInitialized, setHasInitialized] = useState(false);

  // Fetch initial like status - solo una vez al montar el componente
  useEffect(() => {
    // An optimistic entry has no row yet: its status is fetched once the real id arrives.
    if (!isAuthenticated || !entryId || hasInitialized || isTemporaryEntryId(entryId)) return;

    const fetchLikeStatus = async () => {
      try {
        const response = await fetch(`/api/likes/status?entryId=${entryId}`);
        
        if (!response.ok) {
          throw new Error('Failed to fetch like status');
        }
        
        const data = await response.json();
        setIsLiked(data.liked);
        setLikeCount(data.count);
        setHasInitialized(true);
      } catch (err) {
        logger.error('Error fetching like status', { error: String(err) });
        // Don't show error to user, just use initial values
        setHasInitialized(true);
      }
    };

    fetchLikeStatus();
  }, [entryId, isAuthenticated, hasInitialized]);

  // Actualizar cuando cambian los props
  useEffect(() => {
    if (hasInitialized) return;
    
    setIsLiked(initialLiked);
    setLikeCount(initialLikeCount);
  }, [initialLiked, initialLikeCount, hasInitialized]);

  const handleToggleLike = async () => {
    if (!isAuthenticated) {
      setError('Debes iniciar sesión para dar me gusta');
      return;
    }

    if (!entryId) {
      setError('ID de entrada inválido');
      return;
    }
    
    // Si el ID comienza con 'temp-', es un post temporal y no se puede dar like aún
    if (isTemporaryEntryId(entryId)) {
      setError('Este post aún se está guardando, espera un momento');
      
      // Limpiar el error después de 3 segundos
      setTimeout(() => setError(null), 3000);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/likes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entryId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to toggle like');
      }

      const data = await response.json();
      
      // Update state based on response
      setIsLiked(data.liked);
      
      // Optimistically update the like count
      setLikeCount(prevCount => data.liked ? prevCount + 1 : Math.max(0, prevCount - 1));
    } catch (err) {
      logger.error('Error toggling like', { error: String(err) });
      setError('Error al procesar tu me gusta');
      
      // Limpiar el error después de 3 segundos
      setTimeout(() => setError(null), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  const label = isLiked ? 'Quitar me gusta' : 'Dar me gusta';

  return (
    <div className={`flex flex-col ${className}`}>
      <button
        onClick={handleToggleLike}
        disabled={isLoading || !isAuthenticated}
        className={`flex items-center gap-1.5 py-2 transition-opacity duration-150 active:opacity-60 ${
          isLiked ? 'text-ink' : 'text-ink/70'
        } ${isAuthenticated ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
        aria-label={label}
        aria-pressed={isLiked}
        title={isAuthenticated ? label : 'Inicia sesión para dar me gusta'}
      >
        <Heart
          size={18}
          strokeWidth={1.5}
          fill={isLiked ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
        {showCount && (
          <span className="text-meta tabular-nums">
            {formatLikeCount(likeCount)}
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
