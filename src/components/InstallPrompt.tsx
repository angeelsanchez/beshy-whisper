'use client';

import { useState, useEffect } from 'react';
import {
  APP_VISIT_COUNTED_KEY,
  APP_VISIT_COUNT_KEY,
  INSTALL_PROMPT_MIN_VISITS,
} from '@/lib/constants';
import type { NoticeContent } from '@/components/NoticeSlot';

const DISMISSED_KEY = 'installPromptDismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function registerVisit(): number {
  try {
    const previous = Number.parseInt(localStorage.getItem(APP_VISIT_COUNT_KEY) ?? '0', 10);
    const visits = Number.isNaN(previous) ? 0 : previous;
    if (sessionStorage.getItem(APP_VISIT_COUNTED_KEY)) return visits;

    const next = visits + 1;
    localStorage.setItem(APP_VISIT_COUNT_KEY, String(next));
    sessionStorage.setItem(APP_VISIT_COUNTED_KEY, 'true');
    return next;
  } catch {
    return 0;
  }
}

function isDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function useInstallNotice(): NoticeContent | null {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [visits, setVisits] = useState(0);

  useEffect(() => {
    setVisits(registerVisit());
    setDismissed(isDismissed());

    if (isStandalone()) {
      setIsInstalled(true);
      return;
    }

    const handleBeforeInstallPrompt = (e: Event): void => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = (): void => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled || dismissed || !deferredPrompt || visits < INSTALL_PROMPT_MIN_VISITS) {
    return null;
  }

  const handleInstall = async (): Promise<void> => {
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleDismiss = (): void => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED_KEY, 'true');
    } catch {
      // Dismissal then only lasts for this page view.
    }
  };

  return {
    id: 'install',
    message: 'Instala BESHY Whisper para acceder más rápido.',
    action: { label: 'Instalar', onClick: handleInstall },
    onDismiss: handleDismiss,
  };
}
