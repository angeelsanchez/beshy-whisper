'use client';

import * as Sentry from '@sentry/nextjs';
import Link from 'next/link';
import { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: {
        boundary: 'app-error',
        digest: error.digest ?? 'none',
      },
    });
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6 py-12">
      <div role="alert" className="w-full max-w-sm text-center">
        <h2 className="mb-2 text-heading font-semibold">Algo no ha ido bien</h2>
        <p className="mb-6 text-meta text-ink/70">
          Ha ocurrido un error inesperado. Puedes intentarlo de nuevo o volver al feed.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={reset}
            className="rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-canvas transition-opacity duration-150 hover:bg-ink-hover active:opacity-60"
          >
            Reintentar
          </button>
          <Link
            href="/feed"
            className="rounded-lg border border-ink px-5 py-2.5 text-sm font-medium transition-opacity duration-150 active:opacity-60"
          >
            Ir al feed
          </Link>
        </div>
      </div>
    </div>
  );
}
