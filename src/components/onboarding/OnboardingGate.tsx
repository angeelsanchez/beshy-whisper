'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import OnboardingSheet, { type OnboardingResult } from '@/components/onboarding/OnboardingSheet';
import { logger } from '@/lib/logger';
import { saveGuidedModePreference } from '@/lib/guided-entry';
import {
  getPillarHref,
  isOnboardingExcludedPath,
  readOnboardingState,
  saveOnboardingState,
  shouldShowOnboarding,
  type OnboardingPillar,
} from '@/lib/onboarding';

const ONBOARDING_ENDPOINT = '/api/user/onboarding';

interface OnboardingGateProps {
  /** `true` once the name step is settled (not needed, saved or skipped). */
  readonly ready: boolean;
  readonly delayMs?: number;
}

/**
 * `null` only when the server says it cannot tell (migration not applied): the device decides.
 * Any failure counts as "no": a network blip must never show the sheet to someone who already saw it.
 */
async function fetchServerNeedsOnboarding(): Promise<boolean | null> {
  try {
    const response = await fetch(ONBOARDING_ENDPOINT);
    if (!response.ok) return false;
    const data = (await response.json()) as { needsOnboarding?: unknown };
    if (data.needsOnboarding === null) return null;
    return data.needsOnboarding === true;
  } catch (error) {
    logger.warn('Error fetching onboarding status', { detail: String(error) });
    return false;
  }
}

async function persistCompletion(choice: OnboardingPillar | null): Promise<void> {
  try {
    const response = await fetch(ONBOARDING_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ choice }),
    });
    if (!response.ok) logger.warn('Onboarding completion not saved', { status: response.status });
  } catch (error) {
    logger.warn('Error saving onboarding completion', { detail: String(error) });
  }
}

export default function OnboardingGate({ ready, delayMs = 0 }: OnboardingGateProps): React.ReactElement | null {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);
  const userId = status === 'authenticated' ? session?.user?.id ?? null : null;
  const excludedPath = isOnboardingExcludedPath(pathname);

  useEffect(() => {
    if (!ready || !userId || excludedPath || checkedUserId === userId) return;
    let cancelled = false;

    const check = async (): Promise<void> => {
      const localState = readOnboardingState(userId);
      const serverNeedsOnboarding = localState ? false : await fetchServerNeedsOnboarding();
      if (cancelled) return;
      setCheckedUserId(userId);
      if (shouldShowOnboarding({ serverNeedsOnboarding, localState })) setOpen(true);
    };

    const timer = setTimeout(() => void check(), delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, userId, excludedPath, checkedUserId, delayMs]);

  const handleFinish = useCallback(
    ({ choice, goToPillar }: OnboardingResult): void => {
      setOpen(false);
      if (!userId) return;
      saveOnboardingState(userId, { completedAt: new Date().toISOString(), choice });
      void persistCompletion(choice);
      if (!goToPillar || !choice) return;
      if (choice === 'write') saveGuidedModePreference(true);
      router.push(getPillarHref(choice));
    },
    [userId, router],
  );

  if (!open) return null;
  return <OnboardingSheet onFinish={handleFinish} />;
}
