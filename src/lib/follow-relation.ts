import { z } from 'zod';

export const FOLLOW_RELATION_ENDPOINT = '/api/follows/relation';
/** Lo emite `useFollowStatus` al seguir o dejar de seguir; `detail.targetUserId` dice a quién. */
export const FOLLOW_CHANGED_EVENT = 'follow-changed';

export const MUTUAL_FOLLOW_REQUIRED_MESSAGE = 'Para escribiros, tenéis que seguiros mutuamente.';

/** Qué puede hacer quien mira con el perfil de otra persona. */
export interface FollowRelation {
  readonly mutual: boolean;
  readonly canMessage: boolean;
  readonly canVisitTown: boolean;
}

export const NO_RELATION: FollowRelation = { mutual: false, canMessage: false, canVisitTown: false };

type VisitAccessLike = { readonly ok: true } | { readonly ok: false; readonly reason: string };

/**
 * Traduce la comprobación de visita al pueblo (bloqueo → follow mutuo →
 * visitas abiertas) a la relación completa: "cerrado" implica que ya hay
 * follow mutuo sin bloqueo, así que se puede escribir aunque no visitar.
 */
export function relationFromVisitAccess(access: VisitAccessLike): FollowRelation {
  if (access.ok) return { mutual: true, canMessage: true, canVisitTown: true };
  if (access.reason === 'closed') return { mutual: true, canMessage: true, canVisitTown: false };
  return NO_RELATION;
}

const followRelationSchema = z.object({
  mutual: z.boolean(),
  canMessage: z.boolean(),
  canVisitTown: z.boolean(),
});

export function parseFollowRelation(body: unknown): FollowRelation | null {
  const parsed = followRelationSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

export function readFollowChangedTarget(event: Event): string | null {
  if (!(event instanceof CustomEvent)) return null;
  const detail: unknown = event.detail;
  if (typeof detail !== 'object' || detail === null) return null;
  const target = (detail as Record<string, unknown>).targetUserId;
  return typeof target === 'string' ? target : null;
}
