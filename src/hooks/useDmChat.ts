'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { logger } from '@/lib/logger';
import {
  CHAT_PAGE_SIZE,
  TEMP_MESSAGE_PREFIX,
  fetchLatestMessages,
  isTempMessageId,
  mergeLatestMessages,
} from '@/utils/chat-messages';
import type { DirectMessage, ConversationParticipant } from '@/types/dm';

interface ChatUserInfo {
  readonly name: string | null;
  readonly alias: string | null;
  readonly profilePhotoUrl: string | null;
}

interface UseDmChatReturn {
  readonly messages: ReadonlyArray<DirectMessage>;
  readonly loading: boolean;
  readonly loadingMore: boolean;
  readonly hasMore: boolean;
  readonly sending: boolean;
  readonly error: string | null;
  readonly sendMessage: (content: string) => Promise<boolean>;
  readonly loadMore: () => Promise<void>;
}

export function useDmChat(
  conversationId: string,
  userId: string,
  currentUser: ChatUserInfo,
  // Ya no se usa: los datos del remitente llegan de la API. Se mantiene la firma.
  _otherUser: ConversationParticipant
): UseDmChatReturn {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingIdsRef = useRef<Set<string>>(new Set());

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const messagesRef = useRef<ReadonlyArray<DirectMessage>>(messages);
  messagesRef.current = messages;

  const activeConversationRef = useRef(conversationId);
  activeConversationRef.current = conversationId;

  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);

  const fetchMessages = useCallback(
    async (cursor?: string): Promise<void> => {
      const isInitial = !cursor;
      if (isInitial) setLoading(true);
      else setLoadingMore(true);

      try {
        const params = new URLSearchParams({ limit: String(CHAT_PAGE_SIZE) });
        if (cursor) params.set('cursor', cursor);

        const res = await fetch(`/api/messages/${conversationId}?${params}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error ?? 'Error cargando mensajes');
          return;
        }

        const data = await res.json();
        const fetched: DirectMessage[] = data.messages ?? [];
        setHasMore(data.hasMore ?? false);

        if (isInitial) {
          setMessages(fetched.reverse());
        } else {
          setMessages((prev) => [...fetched.reverse(), ...prev]);
        }
        setError(null);
      } catch {
        setError('Error de conexion');
      } finally {
        if (isInitial) setLoading(false);
        else setLoadingMore(false);
      }
    },
    [conversationId]
  );

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const refreshLatest = useCallback(async (): Promise<void> => {
    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }
    refreshInFlightRef.current = true;
    const targetConversationId = conversationId;
    try {
      do {
        refreshQueuedRef.current = false;
        const latest = await fetchLatestMessages<DirectMessage>(
          `/api/messages/${targetConversationId}?limit=${CHAT_PAGE_SIZE}`
        );
        if (!latest) {
          logger.warn('Could not refresh DM messages after realtime event');
          return;
        }
        if (activeConversationRef.current !== targetConversationId) return;
        const sameConversation = latest.filter((m) => m.conversation_id === targetConversationId);
        setMessages((prev) => mergeLatestMessages(prev, sameConversation, (m) => m.sender_id));
      } while (refreshQueuedRef.current);
    } catch (err) {
      logger.warn('Error refreshing DM messages', {
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [conversationId]);

  // Tras la migración RLS el evento solo trae id, conversation_id y created_at
  // (sin content ni sender_id): se usa como aviso para recargar por API.
  const handleRealtimeInsert = useCallback(
    (payload: { new: Record<string, unknown> }): void => {
      const { id, conversation_id: eventConversationId } = payload.new;
      if (typeof eventConversationId === 'string' && eventConversationId !== conversationId) return;

      if (typeof id === 'string') {
        if (pendingIdsRef.current.has(id)) {
          pendingIdsRef.current.delete(id);
          return;
        }
        if (messagesRef.current.some((m) => m.id === id)) return;
      }

      void refreshLatest();
    },
    [conversationId, refreshLatest]
  );

  useEffect(() => {
    const channel = supabase
      .channel(`dm-chat:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        handleRealtimeInsert
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [conversationId, handleRealtimeInsert]);

  const sendMessage = useCallback(
    async (content: string): Promise<boolean> => {
      setSending(true);
      setError(null);

      const tempId = `${TEMP_MESSAGE_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const optimisticMsg: DirectMessage = {
        id: tempId,
        conversation_id: conversationId,
        sender_id: userId,
        content: content.trim(),
        read_at: null,
        created_at: new Date().toISOString(),
        sender_name: currentUserRef.current.name,
        sender_alias: currentUserRef.current.alias,
        sender_profile_photo_url: currentUserRef.current.profilePhotoUrl,
      };

      setMessages((prev) => [...prev, optimisticMsg]);

      try {
        const res = await fetch(`/api/messages/${conversationId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: content.trim() }),
        });

        if (!res.ok) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          const data = await res.json().catch(() => ({}));
          setError(data.error ?? 'Error enviando mensaje');
          return false;
        }

        const data = await res.json();
        const realMsg: DirectMessage = data.message;

        pendingIdsRef.current.add(realMsg.id);

        setMessages((prev) =>
          prev.some((m) => m.id === realMsg.id)
            ? prev.filter((m) => m.id !== tempId)
            : prev.map((m) => (m.id === tempId ? realMsg : m))
        );

        return true;
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setError('Error de conexion');
        return false;
      } finally {
        setSending(false);
      }
    },
    [conversationId, userId]
  );

  const loadMore = useCallback(async (): Promise<void> => {
    if (loadingMore || !hasMore || messages.length === 0) return;
    const oldest = messages[0];
    if (!oldest || isTempMessageId(oldest.id)) return;
    await fetchMessages(oldest.created_at);
  }, [loadingMore, hasMore, messages, fetchMessages]);

  return {
    messages,
    loading,
    loadingMore,
    hasMore,
    sending,
    error,
    sendMessage,
    loadMore,
  };
}
