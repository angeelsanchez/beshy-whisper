'use client';

import { useState, useEffect } from 'react';
import { useNotifications } from '@/hooks/useNotifications';
import { useAuthSession } from '@/hooks/useAuthSession';
import type { NoticeContent } from '@/components/NoticeSlot';

const DISMISSED_KEY = 'notificationBannerDismissed';

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

function storeDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, 'true');
  } catch {
    // Dismissal then only lasts for this page view.
  }
}

export function useNotificationNotice(): NoticeContent | null {
  const { session } = useAuthSession();
  const { permission, requestPermission, registerPushSubscription } = useNotifications();
  const [dismissed, setDismissed] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (readDismissed()) return;

    if (Notification.permission === 'default') {
      setDismissed(false);
    }
  }, [userId]);

  if (dismissed || !userId || permission !== 'default') {
    return null;
  }

  const handleEnable = async (): Promise<void> => {
    setRequesting(true);
    const granted = await requestPermission();
    if (granted) {
      await registerPushSubscription();
    }
    setDismissed(true);
    setRequesting(false);
  };

  const handleDismiss = (): void => {
    setDismissed(true);
    storeDismissed();
  };

  return {
    id: 'notifications',
    message: 'Activa las notificaciones para recibir avisos y recordatorios.',
    action: {
      label: requesting ? 'Activando…' : 'Activar',
      onClick: handleEnable,
      disabled: requesting,
    },
    onDismiss: handleDismiss,
  };
}
