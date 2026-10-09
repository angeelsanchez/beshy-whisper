'use client';

import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { useOfflineNotice } from '@/components/OfflineBanner';
import { useNotificationNotice } from '@/components/NotificationBanner';
import { useInstallNotice } from '@/components/InstallPrompt';
import { useChallengeNotice } from '@/components/ActiveChallengeBanner';

const FEED_PATH = '/feed';

export interface NoticeAction {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
}

export interface NoticeContent {
  readonly id: string;
  readonly message: string;
  readonly action?: NoticeAction;
  readonly onDismiss?: () => void;
  readonly urgent?: boolean;
}

export function pickNotice(
  candidates: ReadonlyArray<NoticeContent | null>,
): NoticeContent | null {
  return candidates.find((candidate) => candidate !== null) ?? null;
}

function NoticeBar({ notice }: { readonly notice: NoticeContent }): React.ReactElement {
  return (
    <div
      role={notice.urgent ? 'alert' : 'status'}
      data-testid="notice-slot"
      className="flex min-h-11 items-center gap-3 bg-ink/5 px-4 text-meta text-ink"
    >
      <p className="min-w-0 flex-1 py-2">{notice.message}</p>
      {notice.action && (
        <button
          type="button"
          onClick={notice.action.onClick}
          disabled={notice.action.disabled}
          className="shrink-0 py-2 font-medium underline underline-offset-2 transition-opacity duration-150 active:opacity-60 disabled:opacity-40"
        >
          {notice.action.label}
        </button>
      )}
      {notice.onDismiss && (
        <button
          type="button"
          onClick={notice.onDismiss}
          aria-label="Cerrar aviso"
          className="-mr-2 shrink-0 p-2 text-ink/70 transition-opacity duration-150 active:opacity-60"
        >
          <X size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default function NoticeSlot(): React.ReactElement | null {
  const pathname = usePathname();
  const offline = useOfflineNotice();
  const notifications = useNotificationNotice();
  const install = useInstallNotice();
  const challenge = useChallengeNotice();

  const notice = pickNotice([
    offline,
    notifications,
    install,
    pathname === FEED_PATH ? challenge : null,
  ]);

  if (!notice) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom,0px))] z-40 border-t border-ink/10 bg-canvas lg:bottom-0 lg:left-20">
      <div className="mx-auto max-w-[600px]">
        <NoticeBar key={notice.id} notice={notice} />
      </div>
    </div>
  );
}
