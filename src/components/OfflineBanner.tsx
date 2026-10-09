'use client';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import type { NoticeContent } from '@/components/NoticeSlot';

const OFFLINE_NOTICE: NoticeContent = {
  id: 'offline',
  message: 'Sin conexión a internet.',
  urgent: true,
};

export function useOfflineNotice(): NoticeContent | null {
  const isOnline = useOnlineStatus();
  return isOnline ? null : OFFLINE_NOTICE;
}
