'use client';

import { Loader2, MessageCircle } from 'lucide-react';
import Avatar from '@/components/Avatar';
import type { ConversationListItem } from '@/types/dm';

interface DmInboxProps {
  readonly conversations: ReadonlyArray<ConversationListItem>;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onSelectConversation: (conversation: ConversationListItem) => void;
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Ahora';
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;
  if (diffDays < 7) return `${diffDays}d`;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export default function DmInbox({
  conversations,
  loading,
  error,
  onSelectConversation,
}: DmInboxProps): React.ReactElement {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-2">
        <p className="text-sm text-ink/60">
          {error}
        </p>
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center bg-ink/10"
        >
          <MessageCircle
            className="w-8 h-8 text-ink/40"
            strokeWidth={1.5}
          />
        </div>
        <p className="text-sm text-ink/60">
          No tienes conversaciones
        </p>
        <p className="text-xs text-ink/40">
          Envia un mensaje a alguien que sigas y te siga
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-current/10">
      {conversations.map((conv) => {
        const displayName = conv.otherUser.name ?? conv.otherUser.alias ?? 'Usuario';
        const preview = conv.lastMessage?.content ?? 'Sin mensajes';
        const hasUnread = conv.unreadCount > 0;

        return (
          <button
            key={conv.id}
            onClick={() => onSelectConversation(conv)}
            className="w-full flex items-center gap-3 px-4 py-3 transition-colors text-left hover:bg-ink/5"
          >
            <div className="relative shrink-0">
              <Avatar
                src={conv.otherUser.profilePhotoUrl}
                name={displayName}
                size="md"
              />
              {hasUnread && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-danger-solid text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                </span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`font-medium truncate ${
                    hasUnread
                      ? 'text-ink'
                      : 'text-ink/80'
                  }`}
                >
                  {displayName}
                </p>
                <span
                  className="text-xs shrink-0 text-ink/40"
                >
                  {formatRelativeTime(conv.lastMessageAt)}
                </span>
              </div>
              <p
                className={`text-sm truncate ${
                  hasUnread
                    ? 'font-medium text-ink/80'
                    : 'text-ink/50'
                }`}
              >
                {conv.lastMessage?.senderId === conv.otherUser.id ? '' : 'Tu: '}
                {preview}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
