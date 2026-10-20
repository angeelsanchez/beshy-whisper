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
import type { InitiativeChatMessage } from '@/types/initiative';

interface ChatUserInfo {
  readonly name: string | null;
  readonly alias: string | null;
  readonly profilePhotoUrl: string | null;
}

interface ChatParticipant {
  readonly user_id: string;
  readonly name: string | null;
  readonly alias: string | null;
  readonly profile_photo_url: string | null;
}

interface UseInitiativeChatReturn {
  readonly messages: ReadonlyArray<InitiativeChatMessage>;
  readonly loading: boolean;
  readonly loadingMore: boolean;
  readonly hasMore: boolean;
  readonly sending: boolean;
  readonly error: string | null;
  readonly sendMessage: (content: string) => Promise<boolean>;
  readonly loadMore: () => Promise<void>;
}

export function useInitiativeChat(
  initiativeId: string,
  userId: string,
  currentUser: ChatUserInfo,
  // Ya no se usa: los datos del autor llegan de la API. Se mantiene la firma.
  _participants: ReadonlyArray<ChatParticipant>,
): UseInitiativeChatReturn {
  const [messages, setMessages] = useState<InitiativeChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingIdsRef = useRef<Set<string>>(new Set());

  const messagesRef = useRef<ReadonlyArray<InitiativeChatMessage>>(messages);
  messagesRef.current = messages;

  const activeInitiativeRef = useRef(initiativeId);
  activeInitiativeRef.current = initiativeId;

  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const fetchMessages = useCallback(async (cursor?: string): Promise<void> => {
    const isInitial = !cursor;
    if (isInitial) setLoading(true);
    else setLoadingMore(true);

    try {
      const params = new URLSearchParams({ limit: String(CHAT_PAGE_SIZE) });
      if (cursor) params.set('cursor', cursor);

      const res = await fetch(`/api/initiatives/${initiativeId}/messages?${params}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Error cargando mensajes');
        return;
      }

      const data = await res.json();
      const fetched: InitiativeChatMessage[] = data.messages ?? [];
      setHasMore(data.hasMore ?? false);

      if (isInitial) {
        setMessages(fetched.reverse());
      } else {
        setMessages(prev => [...fetched.reverse(), ...prev]);
      }
      setError(null);
    } catch {
      setError('Error de conexión');
    } finally {
      if (isInitial) setLoading(false);
      else setLoadingMore(false);
    }
  }, [initiativeId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const refreshLatest = useCallback(async (): Promise<void> => {
    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }
    refreshInFlightRef.current = true;
    const targetInitiativeId = initiativeId;
    try {
      do {
        refreshQueuedRef.current = false;
        const latest = await fetchLatestMessages<InitiativeChatMessage>(
          `/api/initiatives/${targetInitiativeId}/messages?limit=${CHAT_PAGE_SIZE}`,
        );
        if (!latest) {
          logger.warn('Could not refresh initiative messages after realtime event');
          return;
        }
        if (activeInitiativeRef.current !== targetInitiativeId) return;
        const sameInitiative = latest.filter(m => m.initiative_id === targetInitiativeId);
        setMessages(prev => mergeLatestMessages(prev, sameInitiative, m => m.user_id));
      } while (refreshQueuedRef.current);
    } catch (err) {
      logger.warn('Error refreshing initiative messages', {
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [initiativeId]);

  // Tras la migración RLS el evento solo trae id, initiative_id y created_at
  // (sin content ni user_id): se usa como aviso para recargar por API.
  const handleRealtimeInsert = useCallback((payload: { new: Record<string, unknown> }): void => {
    const { id, initiative_id: eventInitiativeId } = payload.new;
    if (typeof eventInitiativeId === 'string' && eventInitiativeId !== initiativeId) return;

    if (typeof id === 'string') {
      if (pendingIdsRef.current.has(id)) {
        pendingIdsRef.current.delete(id);
        return;
      }
      if (messagesRef.current.some(m => m.id === id)) return;
    }

    void refreshLatest();
  }, [initiativeId, refreshLatest]);

  useEffect(() => {
    const channel = supabase
      .channel(`initiative-chat:${initiativeId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'initiative_messages',
        filter: `initiative_id=eq.${initiativeId}`,
      }, handleRealtimeInsert)
      .subscribe();

    return () => {
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [initiativeId, handleRealtimeInsert]);

  const sendMessage = useCallback(async (content: string): Promise<boolean> => {
    setSending(true);
    setError(null);

    const tempId = `${TEMP_MESSAGE_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: InitiativeChatMessage = {
      id: tempId,
      initiative_id: initiativeId,
      user_id: userId,
      content: content.trim(),
      created_at: new Date().toISOString(),
      user_name: currentUserRef.current.name,
      user_alias: currentUserRef.current.alias,
      user_profile_photo_url: currentUserRef.current.profilePhotoUrl,
    };

    setMessages(prev => [...prev, optimisticMsg]);

    try {
      const res = await fetch(`/api/initiatives/${initiativeId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: content.trim() }),
      });

      if (!res.ok) {
        setMessages(prev => prev.filter(m => m.id !== tempId));
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Error enviando mensaje');
        return false;
      }

      const data = await res.json();
      const realMsg: InitiativeChatMessage = data.message;

      pendingIdsRef.current.add(realMsg.id);

      setMessages(prev =>
        prev.some(m => m.id === realMsg.id)
          ? prev.filter(m => m.id !== tempId)
          : prev.map(m => m.id === tempId ? realMsg : m),
      );

      return true;
    } catch {
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setError('Error de conexión');
      return false;
    } finally {
      setSending(false);
    }
  }, [initiativeId, userId]);

  const loadMore = useCallback(async (): Promise<void> => {
    if (loadingMore || !hasMore || messages.length === 0) return;
    const oldest = messages[0];
    if (!oldest || isTempMessageId(oldest.id)) return;
    await fetchMessages(oldest.created_at);
  }, [loadingMore, hasMore, messages, fetchMessages]);

  return { messages, loading, loadingMore, hasMore, sending, error, sendMessage, loadMore };
}
