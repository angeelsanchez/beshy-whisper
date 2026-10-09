'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useAuthSession } from '@/hooks/useAuthSession';
import Feed from '@/components/Feed';
import PullToRefresh from '@/components/PullToRefresh';

const REFRESH_MIN_DELAY_MS = 1000;

async function clearBrowserCaches(): Promise<void> {
  if (!('caches' in window)) return;
  try {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
  } catch {
    // Cache clearing is best-effort
  }
}

export default function FeedPage() {
  const { session, status } = useAuthSession();
  const [refreshKey, setRefreshKey] = useState(0);

  const handleRefresh = async (): Promise<void> => {
    setRefreshKey(prev => prev + 1);
    await new Promise(resolve => setTimeout(resolve, REFRESH_MIN_DELAY_MS));
    await clearBrowserCaches();
  };

  const showLogin = status !== 'loading' && !session;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="fixed inset-x-0 top-0 z-30 border-b border-ink/10 bg-canvas/85 pt-[env(safe-area-inset-top,0px)] backdrop-blur lg:left-20">
        <div className="mx-auto flex h-12 max-w-[600px] items-center justify-between px-4">
          <h1>
            <Image
              src="/Whisper.svg"
              alt="Whisper"
              width={100}
              height={28}
              priority
              className="h-5 w-auto"
              style={{ filter: 'var(--tint-ink)' }}
            />
          </h1>
          <div className="flex items-center gap-1">
            {showLogin && (
              <Link
                href="/login"
                className="px-2 py-2.5 text-meta font-medium underline underline-offset-2 transition-opacity duration-150 active:opacity-60"
              >
                Iniciar sesión
              </Link>
            )}
            <Link
              href="/search"
              className="-mr-2 flex h-11 w-11 items-center justify-center text-ink/70 transition-colors duration-150 hover:text-ink active:opacity-60"
              aria-label="Buscar usuarios"
            >
              <Search size={20} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
      <div aria-hidden="true" className="h-12" />

      <PullToRefresh onRefresh={handleRefresh}>
        <Feed key={refreshKey} />
      </PullToRefresh>
    </div>
  );
}
