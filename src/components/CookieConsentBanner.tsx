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
          className="fixed bottom-0 inset-x-0 z-50 p-4 sm:p-5 bg-app-form-bg border-t border-app-divider shadow-2xl"
        >
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center gap-4">
            <p className="text-sm opacity-90 flex-1">
              Usamos cookies esenciales para que la app funcione. Con tu permiso, usamos también
              analítica para entender qué funciones te resultan útiles.{' '}
              <Link href="/legal/cookies" className="text-amber-500 hover:underline">
                Más información
              </Link>
              .
            </p>
            <div className="flex gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleChoice('rejected')}
                className="px-4 py-2 rounded-full text-sm font-semibold border border-app-divider hover:bg-app-bg"
              >
                Rechazar
              </button>
              <button
                type="button"
                onClick={() => handleChoice('accepted')}
                className="px-4 py-2 rounded-full text-sm font-semibold bg-gradient-to-r from-amber-400 to-orange-500 text-white"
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
