'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { townUserIdSchema } from '@/lib/town';
import TownView from '@/components/town/TownView';
import TownVisit from '@/components/town/TownVisit';

/** `/pueblo` = tu pueblo; `/pueblo?visitar=<id>` = visita de solo lectura a un amigo. */
function PuebloContent(): React.ReactElement {
  const params = useSearchParams();
  const visit = townUserIdSchema.safeParse(params.get('visitar'));
  return visit.success ? <TownVisit userId={visit.data} /> : <TownView />;
}

export default function PuebloPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();

  useEffect(() => {
    if (!isLoading && !session) router.replace('/login');
  }, [isLoading, session, router]);

  if (isLoading || !session) return null;

  return (
    <div className="min-h-screen bg-canvas pb-24 text-ink lg:pb-8 lg:pl-20">
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <Suspense fallback={null}>
          <PuebloContent />
        </Suspense>
      </div>
    </div>
  );
}
