'use client';

import { CircleAlert } from 'lucide-react';
import { useRef, useEffect, useCallback } from 'react';
import { useInitiativeChat } from '@/hooks/useInitiativeChat';
import type { InitiativeParticipant } from '@/types/initiative';
import InitiativeChatMessage from '@/components/InitiativeChatMessage';
import InitiativeChatInput from '@/components/InitiativeChatInput';

interface InitiativeChatProps {
  readonly initiativeId: string;
  readonly userId: string;
  readonly userName: string | null;
  readonly userAlias: string | null;
  readonly userPhotoUrl: string | null;
  readonly participants: ReadonlyArray<InitiativeParticipant>;
  readonly isDay?: boolean;
}

export default function InitiativeChat({
  initiativeId,
  userId,
  userName,
  userAlias,
  userPhotoUrl,
  participants,
}: InitiativeChatProps): React.ReactElement {
  const {
    messages,
    loading,
    loadingMore,
    hasMore,
    sending,
    error,
    sendMessage,
    loadMore,
  } = useInitiativeChat(
    initiativeId,
    userId,
    { name: userName, alias: userAlias, profilePhotoUrl: userPhotoUrl },
    participants,
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const prevMessageCountRef = useRef(0);

  const scrollToBottom = useCallback((): void => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    if (!loading && messages.length > 0 && prevMessageCountRef.current === 0) {
      requestAnimationFrame(scrollToBottom);
    }
    prevMessageCountRef.current = messages.length;
  }, [loading, messages.length, scrollToBottom]);

  useEffect(() => {
    if (isAtBottomRef.current && messages.length > 0) {
      requestAnimationFrame(scrollToBottom);
    }
  }, [messages.length, scrollToBottom]);

  const handleScroll = useCallback((): void => {
    const el = scrollRef.current;
    if (!el) return;
    isAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  }, []);

  const handleSend = useCallback(async (content: string): Promise<boolean> => {
    isAtBottomRef.current = true;
    return sendMessage(content);
  }, [sendMessage]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center flex-1 min-h-0">
        <div className="w-5 h-5 border-2 rounded-full animate-spin border-ink/20 border-t-ink" />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {error && (
        <div role="alert" className="flex items-center justify-center gap-2 px-4 py-2 text-meta font-medium text-ink">
          <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          {error}
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 py-2 min-h-0"
      >
        {hasMore && (
          <div className="text-center py-2">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="text-meta px-3 py-1.5 rounded-full transition-opacity border border-ink/10 text-ink/70 active:opacity-60"
            >
              {loadingMore ? 'Cargando...' : 'Cargar más'}
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-ink/70">Todavía no hay mensajes. Sé el primero en escribir.</p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const showHeader = !prev || prev.user_id !== msg.user_id;

            return (
              <InitiativeChatMessage
                key={msg.id}
                message={msg}
                isOwnMessage={msg.user_id === userId}
                showHeader={showHeader}
              />
            );
          })
        )}
      </div>

      <InitiativeChatInput
        sending={sending}
        onSend={handleSend}
      />
    </div>
  );
}
