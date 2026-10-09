'use client';

import { useState, useEffect } from 'react';
import { useActiveChallenge } from '@/hooks/useActiveChallenge';
import type { NoticeContent } from '@/components/NoticeSlot';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DISMISSED_KEY_PREFIX = 'activeChallengeDismissed:';

function getDaysLeft(endDate: string): number {
  return Math.max(0, Math.ceil((new Date(endDate).getTime() - Date.now()) / MS_PER_DAY) + 1);
}

function isDismissed(challengeId: string): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY_PREFIX + challengeId) !== null;
  } catch {
    return false;
  }
}

export function useChallengeNotice(): NoticeContent | null {
  const { challenge, loading } = useActiveChallenge();
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const challengeId = challenge?.id ?? null;

  useEffect(() => {
    if (challengeId && isDismissed(challengeId)) setDismissedId(challengeId);
  }, [challengeId]);

  if (loading || !challenge || dismissedId === challenge.id) return null;

  const daysLeft = getDaysLeft(challenge.end_date);

  const handleDismiss = (): void => {
    setDismissedId(challenge.id);
    try {
      sessionStorage.setItem(DISMISSED_KEY_PREFIX + challenge.id, 'true');
    } catch {
      // Dismissal then only lasts for this page view.
    }
  };

  return {
    id: `challenge-${challenge.id}`,
    message: `Reto semanal: ${challenge.title}. ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'} restantes.`,
    onDismiss: handleDismiss,
  };
}
