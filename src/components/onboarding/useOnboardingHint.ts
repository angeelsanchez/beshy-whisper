'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import {
  readOnboardingState,
  resolveOnboardingHint,
  saveOnboardingState,
  toLocalDateKey,
  type OnboardingHintData,
  type OnboardingState,
} from '@/lib/onboarding';

export interface UseOnboardingHintResult {
  readonly hint: OnboardingHintData | null;
  readonly dismiss: () => void;
}

/** One quiet "next step" during the first days after onboarding; hidden for the rest of the day once dismissed. */
export function useOnboardingHint(): UseOnboardingHintResult {
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const [state, setState] = useState<OnboardingState | null>(null);

  useEffect(() => {
    setState(userId ? readOnboardingState(userId) : null);
  }, [userId]);

  const hint = useMemo(() => resolveOnboardingHint(state, new Date()), [state]);

  const dismiss = useCallback((): void => {
    if (!userId || !state) return;
    const next: OnboardingState = { ...state, hintDismissedOn: toLocalDateKey(new Date()) };
    saveOnboardingState(userId, next);
    setState(next);
  }, [userId, state]);

  return { hint, dismiss };
}
