'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FOLLOW_CHANGED_EVENT,
  FOLLOW_RELATION_ENDPOINT,
  parseFollowRelation,
  readFollowChangedTarget,
  type FollowRelation,
} from '@/lib/follow-relation';
import { logger } from '@/lib/logger';

export interface FollowRelationState {
  /** `null` mientras carga o si falla: las rutas de destino deciden. */
  readonly relation: FollowRelation | null;
  readonly loading: boolean;
}

/** Relación (follow mutuo, mensajes, visitas) con `targetUserId`; se refresca al seguir o dejar de seguir. */
export function useFollowRelation(targetUserId: string | null | undefined, enabled: boolean): FollowRelationState {
  const [relation, setRelation] = useState<FollowRelation | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const active = enabled && Boolean(targetUserId);

  const load = useCallback(async (target: string, signal?: AbortSignal): Promise<void> => {
    try {
      const params = new URLSearchParams({ targetUserId: target });
      const res = await fetch(`${FOLLOW_RELATION_ENDPOINT}?${params.toString()}`, { signal, cache: 'no-store' });
      if (signal?.aborted) return;
      setRelation(res.ok ? parseFollowRelation(await res.json()) : null);
    } catch (error) {
      if (signal?.aborted) return;
      logger.warn('Could not check the follow relation', { detail: error instanceof Error ? error.message : String(error) });
      setRelation(null);
    }
    setCheckedFor(target);
  }, []);

  useEffect(() => {
    if (!active || !targetUserId) {
      setRelation(null);
      return;
    }
    const controller = new AbortController();
    void load(targetUserId, controller.signal);

    const onFollowChanged = (event: Event): void => {
      if (readFollowChangedTarget(event) === targetUserId) void load(targetUserId);
    };
    window.addEventListener(FOLLOW_CHANGED_EVENT, onFollowChanged);
    return () => {
      controller.abort();
      window.removeEventListener(FOLLOW_CHANGED_EVENT, onFollowChanged);
    };
  }, [active, targetUserId, load]);

  return { relation: active ? relation : null, loading: active && checkedFor !== targetUserId };
}
