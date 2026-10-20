import type { FrogTemplate, FrogBarrier } from '@/data/frog-templates';
import type { Frog, FrogAction, FrogFeatures, WeeklyReview } from '@/lib/frogs';
import type { ShareOverview } from '@/lib/frog-share';

/** Cliente fino de /api/frogs/**. Lanza FrogApiError con el mensaje del servidor. */

export class FrogApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly upgradeRequired: boolean
  ) {
    super(message);
  }
}

const GENERIC_ERROR = 'No se pudo guardar. Inténtalo de nuevo.';

interface ErrorBody {
  readonly error?: unknown;
  readonly upgradeRequired?: unknown;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  const body = (await response.json().catch(() => ({}))) as T & ErrorBody;
  if (!response.ok) {
    const message = typeof body.error === 'string' ? body.error : GENERIC_ERROR;
    throw new FrogApiError(message, response.status, body.upgradeRequired === true);
  }
  return body;
}

const json = (method: string, payload?: unknown): RequestInit => ({
  method,
  body: payload === undefined ? undefined : JSON.stringify(payload),
});

export interface FrogsOverview {
  readonly today: Frog | null;
  readonly tomorrow: Frog | null;
  readonly features: FrogFeatures;
}

export interface CreateFrogPayload {
  readonly title: string;
  readonly firstStep: string;
  readonly barrier?: FrogBarrier | null;
  readonly forDate?: 'today' | 'tomorrow';
}

export interface UpdateFrogPayload {
  readonly title?: string;
  readonly firstStep?: string;
  readonly barrier?: FrogBarrier | null;
  readonly action?: FrogAction;
  readonly feeling?: string | null;
}

export interface ReminderSettings {
  readonly enabled: boolean;
  readonly time: string;
}

export interface ShareOverviewResponse extends ShareOverview {
  readonly canInvite: boolean;
}

export interface HistoryPage {
  readonly frogs: ReadonlyArray<Frog>;
  readonly nextBefore: string | null;
}

const frogResult = async (promise: Promise<{ readonly frog: Frog }>): Promise<Frog> => (await promise).frog;

export const frogApi = {
  overview: (): Promise<FrogsOverview> => request('/api/frogs'),
  create: (payload: CreateFrogPayload): Promise<Frog> => frogResult(request('/api/frogs', json('POST', payload))),
  update: (frogId: string, payload: UpdateFrogPayload): Promise<Frog> =>
    frogResult(request(`/api/frogs/${frogId}`, json('PATCH', payload))),
  remove: (frogId: string): Promise<unknown> => request(`/api/frogs/${frogId}`, json('DELETE')),
  addSteps: (frogId: string, parentId: string | null, texts: ReadonlyArray<string>): Promise<Frog> =>
    frogResult(request(`/api/frogs/${frogId}/steps`, json('POST', { parentId, texts }))),
  updateStep: (frogId: string, stepId: string, payload: { readonly text?: string; readonly done?: boolean }): Promise<Frog> =>
    frogResult(request(`/api/frogs/${frogId}/steps/${stepId}`, json('PATCH', payload))),
  removeStep: (frogId: string, stepId: string): Promise<Frog> =>
    frogResult(request(`/api/frogs/${frogId}/steps/${stepId}`, json('DELETE'))),
  templates: async (barrier: FrogBarrier): Promise<FrogTemplate | null> =>
    (await request<{ readonly templates: ReadonlyArray<FrogTemplate> }>(`/api/frogs/templates?barrier=${barrier}`)).templates[0] ?? null,
  history: (before?: string): Promise<HistoryPage> =>
    request(before ? `/api/frogs/history?before=${encodeURIComponent(before)}` : '/api/frogs/history'),
  review: (): Promise<{ readonly review: WeeklyReview; readonly isSunday: boolean }> => request('/api/frogs/review'),
  reminder: (): Promise<ReminderSettings> => request('/api/frogs/reminder'),
  saveReminder: (settings: ReminderSettings): Promise<ReminderSettings> => request('/api/frogs/reminder', json('PUT', settings)),
  share: (): Promise<ShareOverviewResponse> => request('/api/frogs/share'),
  invite: (partnerId: string): Promise<unknown> => request('/api/frogs/share', json('POST', { partnerId })),
  updateShare: (payload: { readonly action?: 'accept'; readonly sharesContent?: boolean }): Promise<unknown> =>
    request('/api/frogs/share', json('PATCH', payload)),
  endShare: (): Promise<unknown> => request('/api/frogs/share', json('DELETE')),
  saveAsPrivateWhisper: (mensaje: string, franja: 'DIA' | 'NOCHE'): Promise<unknown> =>
    request('/api/posts/create', json('POST', { mensaje, franja, is_private: true })),
};

export function errorMessage(error: unknown): string {
  return error instanceof FrogApiError ? error.message : GENERIC_ERROR;
}
