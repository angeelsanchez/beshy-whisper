'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

const BUTTON_STYLE = {
  padding: '0.75rem 1.5rem',
  borderRadius: '0.5rem',
  fontSize: '1rem',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
} as const;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: {
        boundary: 'global-error',
        digest: error.digest ?? 'none',
      },
    });
  }, [error]);

  return (
    <html lang="es">
      <body style={{
        fontFamily: 'system-ui, -apple-system, sans-serif',
        backgroundColor: '#FAFAFA',
        color: '#141414',
        margin: 0,
        padding: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        textAlign: 'center',
      }}>
        <div role="alert" aria-live="assertive" style={{ padding: '2rem', maxWidth: '400px' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '0.5rem' }}>
            Algo salió mal
          </h1>
          <p style={{ opacity: 0.7, marginBottom: '1.5rem', fontSize: '0.9rem' }}>
            Intenta recargar la página. Si el problema persiste, limpia la caché del navegador.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => reset()}
              style={{
                ...BUTTON_STYLE,
                backgroundColor: '#141414',
                color: '#FAFAFA',
                border: '1px solid #141414',
              }}
            >
              Reintentar
            </button>
            <button
              onClick={() => {
                if ('caches' in window) {
                  caches.keys().then(names => names.forEach(n => caches.delete(n)));
                }
                window.location.href = '/';
              }}
              style={{
                ...BUTTON_STYLE,
                backgroundColor: 'transparent',
                color: '#141414',
                border: '1px solid #141414',
              }}
            >
              Limpiar caché
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
