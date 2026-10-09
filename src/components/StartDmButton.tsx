'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Loader2 } from 'lucide-react';

interface StartDmButtonProps {
  readonly targetUserId: string;
  readonly className?: string;
}

export default function StartDmButton({
  targetUserId,
  className = '',
}: StartDmButtonProps): React.ReactElement {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleClick = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/messages/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId }),
      });

      if (!res.ok) {
        return;
      }

      const data = await res.json();
      router.push(`/messages?chat=${data.conversationId}`);
    } finally {
      setLoading(false);
    }
  }, [targetUserId, router]);

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className={`flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors active:opacity-60 border border-ink/10 text-ink hover:bg-ink/5 ${loading ? 'opacity-50' : ''} ${className}`}
      aria-label="Enviar mensaje"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <MessageCircle className="w-[18px] h-[18px]" strokeWidth={1.5} />
      )}
      <span>Enviar mensaje</span>
    </button>
  );
}
