'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import SapoView from '@/components/frogs/SapoView';

export default function SapoPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();

  useEffect(() => {
    if (!isLoading && !session) router.replace('/login');
  }, [isLoading, session, router]);

  if (isLoading || !session) return null;

  return (
    <div className="min-h-screen bg-canvas pb-24 text-ink lg:pb-8 lg:pl-20">
      <div className="mx-auto max-w-lg px-4 pt-6">
        <SapoView />
      </div>
    </div>
  );
}
