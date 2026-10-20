'use client';

import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';

const CACHE_TTL_MS = 5 * 60 * 1000;

interface BlockState {
  readonly blocked: ReadonlySet<string>;
  readonly blockedBy: ReadonlySet<string>;
}

const EMPTY_STATE: BlockState = { blocked: new Set(), blockedBy: new Set() };

// Caché compartida entre todos los componentes que usan el hook: bloquear desde
// un menú oculta al instante los whispers del feed y la conversación del inbox.
let cache: BlockState = EMPTY_STATE;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<(state: BlockState) => void>();

function publish(next: BlockState): void {
  cache = next;
  listeners.forEach((listener) => listener(next));
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

async function loadBlocks(): Promise<void> {
  try {
    const res = await fetch('/api/blocks');
    if (!res.ok) return;
    const body: unknown = await res.json();
    if (typeof body !== 'object' || body === null) return;
    const { blocked, blockedBy } = body as { blocked?: unknown; blockedBy?: unknown };
    if (!isIdList(blocked) || !isIdList(blockedBy)) return;
    fetchedAt = Date.now();
    publish({ blocked: new Set(blocked), blockedBy: new Set(blockedBy) });
  } catch (err) {
    logger.warn('Error loading blocked users', { detail: err instanceof Error ? err.message : String(err) });
  }
}

function ensureLoaded(force: boolean): Promise<void> {
  if (!force && Date.now() - fetchedAt < CACHE_TTL_MS) return Promise.resolve();
  if (!inflight) {
    inflight = loadBlocks().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

/** Solo para tests: vacía la caché compartida. */
export function resetBlockedUsersCache(): void {
  cache = EMPTY_STATE;
  fetchedAt = 0;
  inflight = null;
  listeners.clear();
}

export interface UseBlockedUsersResult {
  readonly blocked: ReadonlySet<string>;
  readonly blockedBy: ReadonlySet<string>;
  readonly isHidden: (userId: string | null | undefined) => boolean;
  readonly markBlocked: (userId: string) => void;
  readonly markUnblocked: (userId: string) => void;
  readonly refresh: () => Promise<void>;
}

export function useBlockedUsers(enabled: boolean = true): UseBlockedUsersResult {
  const [state, setState] = useState<BlockState>(enabled ? cache : EMPTY_STATE);

  useEffect(() => {
    if (!enabled) {
      setState(EMPTY_STATE);
      return;
    }
    listeners.add(setState);
    setState(cache);
    void ensureLoaded(false);
    return () => {
      listeners.delete(setState);
    };
  }, [enabled]);

  const isHidden = useCallback(
    (userId: string | null | undefined): boolean =>
      userId ? state.blocked.has(userId) || state.blockedBy.has(userId) : false,
    [state],
  );

  const markBlocked = useCallback((userId: string): void => {
    publish({ blocked: new Set([...cache.blocked, userId]), blockedBy: cache.blockedBy });
  }, []);

  const markUnblocked = useCallback((userId: string): void => {
    const blocked = new Set(cache.blocked);
    blocked.delete(userId);
    publish({ blocked, blockedBy: cache.blockedBy });
  }, []);

  const refresh = useCallback((): Promise<void> => ensureLoaded(true), []);

  return { blocked: state.blocked, blockedBy: state.blockedBy, isHidden, markBlocked, markUnblocked, refresh };
}
