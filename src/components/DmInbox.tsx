'use client';

import { CircleAlert, Loader2 } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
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
  const { isHidden } = useBlockedUsers();
  const visibleConversations = conversations.filter((conv) => !isHidden(conv.otherUser.id));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-5 h-5 animate-spin text-ink/70" strokeWidth={1.5} />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex items-center justify-center h-64 gap-2 px-4">
        <CircleAlert className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} />
        <p className="text-sm font-medium text-ink">{error}</p>
      </div>
    );
  }

  if (visibleConversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-1 px-4 text-center">
        <p className="text-sm text-ink">No tienes conversaciones</p>
        <p className="text-meta text-ink/70">
          Envía un mensaje a alguien que sigas y te siga.
        </p>
      </div>
    );
  }

  return (
    <ul className="overflow-hidden rounded-xl bg-field">
      {visibleConversations.map((conv) => {
        const displayName = conv.otherUser.name ?? conv.otherUser.alias ?? 'Usuario';
        const preview = conv.lastMessage?.content ?? 'Sin mensajes';
        const hasUnread = conv.unreadCount > 0;

        return (
          <li key={conv.id} className="border-b border-ink/10 last:border-b-0">
            <button
              onClick={() => onSelectConversation(conv)}
              className="w-full flex items-center gap-3 px-4 py-3 transition-opacity text-left active:opacity-60"
            >
              <Avatar
                src={conv.otherUser.profilePhotoUrl}
                name={displayName}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={`truncate text-ink ${hasUnread ? 'font-semibold' : 'font-medium'}`}>
                    {displayName}
                  </p>
                  <span className="text-meta tabular-nums shrink-0 text-ink/70">
                    {formatRelativeTime(conv.lastMessageAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm truncate text-ink/70">
                    {conv.lastMessage?.senderId === conv.otherUser.id ? '' : 'Tú: '}
                    {preview}
                  </p>
                  {hasUnread && (
                    <span
                      role="img"
                      aria-label="Sin leer"
                      className="shrink-0 w-1.5 h-1.5 rounded-full bg-ink"
                    />
                  )}
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
