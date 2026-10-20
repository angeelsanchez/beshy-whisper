'use client';

import { useRef, useEffect, useCallback } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Avatar from '@/components/Avatar';
import DmMessage from '@/components/DmMessage';
import DmChatInput from '@/components/DmChatInput';
import UserSafetyActions from '@/components/UserSafetyActions';
import { useDmChat } from '@/hooks/useDmChat';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
import type { ConversationParticipant } from '@/types/dm';

interface DmConversationProps {
  readonly conversationId: string;
  readonly otherUser: ConversationParticipant;
  readonly userId: string;
  readonly userName: string | null;
  readonly userAlias: string | null;
  readonly userPhotoUrl: string | null;
  readonly isDay?: boolean;
  readonly onBack: () => void;
}

export default function DmConversation({
  conversationId,
  otherUser,
  userId,
  userName,
  userAlias,
  userPhotoUrl,
  onBack,
}: DmConversationProps): React.ReactElement {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { messages, loading, loadingMore, hasMore, sending, error, sendMessage, loadMore } =
    useDmChat(
      conversationId,
      userId,
      { name: userName, alias: userAlias, profilePhotoUrl: userPhotoUrl },
      otherUser
    );

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!loading && messages.length > 0) {
      scrollToBottom();
    }
  }, [loading, messages.length, scrollToBottom]);

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container || loadingMore || !hasMore) return;

    if (container.scrollTop < 100) {
      loadMore();
    }
  }, [loadingMore, hasMore, loadMore]);

  const { isHidden } = useBlockedUsers();
  const displayName = otherUser.name ?? otherUser.alias ?? 'Usuario';
  const isBlocked = isHidden(otherUser.id);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header
        className="shrink-0 flex items-center gap-3 px-4 pb-2 border-b border-ink/10 bg-canvas"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <button
          onClick={onBack}
          aria-label="Volver"
          className="p-1 -ml-1 rounded-lg transition-opacity active:opacity-60"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
        </button>
        <Avatar src={otherUser.profile_photo_url} name={displayName} size="sm" />
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate text-ink">
            {displayName}
          </p>
          <p className="text-meta truncate text-ink/70">
            @{otherUser.alias}
          </p>
        </div>
        <UserSafetyActions targetUserId={otherUser.id} targetName={displayName} />
      </header>

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-2 flex flex-col bg-canvas"
      >
        {loading ? (
          <div className="flex items-center justify-center flex-1">
            <Loader2 className="w-5 h-5 animate-spin text-ink/70" strokeWidth={1.5} />
          </div>
        ) : error ? (
          <div className="flex items-center justify-center flex-1">
            <p className="text-sm text-ink/70">
              {error}
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 gap-2">
            <p className="text-sm text-ink/70">
              Inicia la conversación con {displayName}
            </p>
          </div>
        ) : (
          <div className="mt-auto">
            {loadingMore && (
              <div className="flex justify-center py-2">
                <Loader2 className="w-5 h-5 animate-spin text-ink/70" strokeWidth={1.5} />
              </div>
            )}
            {messages.map((msg, idx) => {
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const showHeader = !prevMsg || prevMsg.sender_id !== msg.sender_id;
              return (
                <DmMessage
                  key={msg.id}
                  message={msg}
                  isOwnMessage={msg.sender_id === userId}
                  showHeader={showHeader}
                />
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {isBlocked ? (
        <p className="shrink-0 border-t border-ink/10 bg-canvas px-4 py-3 text-center text-meta text-ink/70">
          No podéis escribiros en esta conversación.
        </p>
      ) : (
        <DmChatInput sending={sending} onSend={sendMessage} />
      )}
    </div>
  );
}
