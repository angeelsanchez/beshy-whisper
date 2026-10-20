'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { logger } from '@/lib/logger';
import type { PaidPlan } from '@/components/billing/unlock-lines';

export const CONFIRM_ENDPOINT = '/api/billing/confirm';
export const POLL_INTERVAL_MS = 2000;
export const POLL_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = POLL_TIMEOUT_MS / POLL_INTERVAL_MS;

const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_MANY = 429;
const HTTP_SERVER_ERROR = 500;

export interface ConfirmedPlan {
  readonly planCode: PaidPlan;
  readonly status: string;
  readonly currentPeriodEnd: string | null;
}

export type ConfirmationErrorReason = 'signed_out' | 'failed';

export type ConfirmationState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'pending' }
  | { readonly phase: 'processing' }
  | { readonly phase: 'active'; readonly plan: ConfirmedPlan }
  | { readonly phase: 'error'; readonly reason: ConfirmationErrorReason };

type Attempt =
  | { readonly kind: 'active'; readonly plan: ConfirmedPlan }
  | { readonly kind: 'retry' }
  | { readonly kind: 'error'; readonly reason: ConfirmationErrorReason };

const RETRY: Attempt = { kind: 'retry' };

function isConfirmedPlan(body: unknown): body is ConfirmedPlan {
  if (typeof body !== 'object' || body === null) return false;
  const { planCode, status, currentPeriodEnd } = body as Record<string, unknown>;
  return (
    (planCode === 'plus' || planCode === 'pro') &&
    typeof status === 'string' &&
    (currentPeriodEnd === null || typeof currentPeriodEnd === 'string')
  );
}

/**
 * Only answers that cannot change on retry (401, 4xx) end the wait. A rate
 * limit, a 5xx or a dropped connection keep polling: the user already paid,
 * and the webhook will finish the job if this page cannot.
 */
async function attemptConfirmation(sessionId: string): Promise<Attempt> {
  let res: Response;
  try {
    res = await fetch(CONFIRM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
  } catch {
    return RETRY;
  }
  if (res.status === HTTP_UNAUTHORIZED) return { kind: 'error', reason: 'signed_out' };
  if (res.status === HTTP_TOO_MANY || res.status >= HTTP_SERVER_ERROR) return RETRY;
  if (!res.ok) return { kind: 'error', reason: 'failed' };

  const body: unknown = await res.json().catch(() => null);
  return isConfirmedPlan(body) ? { kind: 'active', plan: body } : RETRY;
}

type SessionUpdate = ReturnType<typeof useSession>['update'];

async function refreshEntitlements(update: SessionUpdate): Promise<void> {
  try {
    await update({ refreshEntitlements: true });
  } catch (err) {
    logger.warn('Session refresh after checkout failed', { detail: err instanceof Error ? err.message : String(err) });
  }
}

/** Confirms the Checkout Session, polling while Stripe settles, and refreshes the JWT plan on success. */
export function useCheckoutConfirmation(sessionId: string | null): ConfirmationState {
  const { update } = useSession();
  const [state, setState] = useState<ConfirmationState>(
    sessionId ? { phase: 'loading' } : { phase: 'error', reason: 'failed' }
  );

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async (attempt: number): Promise<void> => {
      const result = await attemptConfirmation(sessionId);
      if (cancelled) return;
      if (result.kind === 'active') {
        await refreshEntitlements(update);
        if (!cancelled) setState({ phase: 'active', plan: result.plan });
        return;
      }
      if (result.kind === 'error') {
        setState({ phase: 'error', reason: result.reason });
        return;
      }
      if (attempt >= MAX_ATTEMPTS) {
        setState({ phase: 'processing' });
        return;
      }
      setState({ phase: 'pending' });
      timer = setTimeout(() => void run(attempt + 1), POLL_INTERVAL_MS);
    };

    void run(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // update is stable for the page's lifetime; re-running would re-confirm.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  return state;
}
