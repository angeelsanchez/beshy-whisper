'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import FocusView from '@/components/focus/FocusView';
import { BUILD_TARGET_PARAM, kindFromBuildParam } from '@/lib/build-targets';

/** `/focus?construir=biblioteca` preselecciona ese edificio (id validado contra los conocidos). */
function FocusContent(): React.ReactElement {
  const params = useSearchParams();
  return <FocusView requestedTarget={kindFromBuildParam(params.get(BUILD_TARGET_PARAM))} />;
}

export default function FocusPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();

  useEffect(() => {
    if (!isLoading && !session) router.replace('/login');
  }, [isLoading, session, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/70">Cargando...</p>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="min-h-screen pb-24 lg:pb-8 lg:pl-20 bg-canvas">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        <h1 className="text-title font-semibold text-ink">Foco</h1>
        <Suspense fallback={null}>
          <FocusContent />
        </Suspense>
      </div>
    </div>
  );
}
