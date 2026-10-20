'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import { readCookieConsent, writeCookieConsent, type CookieConsent } from '@/lib/cookie-consent';

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export default function CookieConsentBanner() {
  const [consent, setConsent] = useState<CookieConsent | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setConsent(readCookieConsent());
    setReady(true);
  }, []);

  const handleChoice = (choice: CookieConsent) => {
    writeCookieConsent(choice);
    setConsent(choice);
  };

  return (
    <>
      {consent === 'accepted' && GA_MEASUREMENT_ID && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            strategy="afterInteractive"
          />
          <Script id="google-analytics" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}');`}
          </Script>
        </>
      )}

      {ready && consent === null && (
        <div
          role="dialog"
          aria-label="Preferencias de cookies"
          className="fixed inset-x-0 bottom-0 z-[80] border-t border-ink/10 bg-canvas px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] text-ink"
        >
          <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p className="flex-1 text-meta text-ink/70">
              Usamos cookies esenciales para que la app funcione. Con tu permiso, usamos también
              analítica para entender qué funciones te resultan útiles.{' '}
              <Link href="/legal/cookies" className="text-ink underline underline-offset-4">
                Más información
              </Link>
              .
            </p>
            <div className="flex shrink-0 gap-4">
              <button
                type="button"
                onClick={() => handleChoice('rejected')}
                className="py-2 text-meta font-medium text-ink/70 transition-opacity hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
              >
                Rechazar
              </button>
              <button
                type="button"
                onClick={() => handleChoice('accepted')}
                className="py-2 text-meta font-semibold text-ink underline underline-offset-4 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
