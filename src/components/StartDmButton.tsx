'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Loader2 } from 'lucide-react';
import { logger } from '@/lib/logger';
import { MUTUAL_FOLLOW_REQUIRED_MESSAGE } from '@/lib/follow-relation';

const HTTP_FORBIDDEN = 403;
const GENERIC_ERROR = 'No se pudo abrir la conversación. Inténtalo de nuevo.';

interface StartDmButtonProps {
  readonly targetUserId: string;
  readonly className?: string;
}

function readConversationId(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const id = (body as Record<string, unknown>).conversationId;
  return typeof id === 'string' ? id : null;
}

/**
 * Abre (o crea) la conversación 1:1. Quien lo pinta debería ocultarlo sin
 * follow mutuo (`useFollowRelation`); si aun así el servidor lo rechaza
 * (p. ej. alguien dejó de seguir), se explica en línea en vez de no hacer nada.
 */
export default function StartDmButton({
  targetUserId,
  className = '',
}: StartDmButtonProps): React.ReactElement {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/messages/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId }),
      });

      if (!res.ok) {
        setError(res.status === HTTP_FORBIDDEN ? MUTUAL_FOLLOW_REQUIRED_MESSAGE : GENERIC_ERROR);
        return;
      }

      const conversationId = readConversationId(await res.json());
      if (!conversationId) {
        setError(GENERIC_ERROR);
        return;
      }
      router.push(`/messages?chat=${conversationId}`);
    } catch (err) {
      logger.warn('Could not start a conversation', { detail: err instanceof Error ? err.message : String(err) });
      setError(GENERIC_ERROR);
    } finally {
      setLoading(false);
    }
  }, [targetUserId, router]);

  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        aria-describedby={error ? `dm-error-${targetUserId}` : undefined}
        className={`flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors active:opacity-60 border border-ink/10 text-ink hover:bg-ink/5 ${loading ? 'opacity-50' : ''} ${className}`}
        aria-label="Enviar mensaje"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <MessageCircle className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
        )}
        <span>Enviar mensaje</span>
      </button>
      {error && (
        <span id={`dm-error-${targetUserId}`} role="alert" className="max-w-[16rem] text-center text-meta text-ink/70">
          {error}
        </span>
      )}
    </span>
  );
}
