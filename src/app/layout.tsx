import type { Metadata } from "next";
import "./globals.css";
import { Geist, Literata } from "next/font/google";
import { Providers } from "./providers";
import { BASE_URL, IS_STAGING } from "@/lib/constants";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import ReferralCapture from "@/components/ReferralCapture";
import { buildThemeClassScript } from "@/lib/theme";

const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
});

const literata = Literata({
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
  variable: "--font-literata",
});

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: "BESHY Whisper - Journaling Diario Anónimo",
    template: "%s | BESHY Whisper",
  },
  description:
    "Transforma tu vida con journaling diario anónimo. Escribe susurros, conecta con una comunidad, trackea hábitos y construye una rutina de bienestar. Gratis y en español.",
  keywords: [
    "journaling diario",
    "diario anónimo",
    "bienestar",
    "reflexión personal",
    "hábitos diarios",
    "escritura terapéutica",
    "mindfulness",
    "diario personal",
    "red social journaling",
    "PWA journaling",
  ],
  authors: [{ name: "BESHY" }],
  creator: "BESHY",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BESHY Whisper",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "es_ES",
    url: BASE_URL,
    siteName: "BESHY Whisper",
    title: "BESHY Whisper - Journaling Diario Anónimo",
    description:
      "Transforma tu vida con journaling diario. Escribe susurros anónimos, conecta con otros y construye hábitos de bienestar.",
  },
  twitter: {
    card: "summary_large_image",
    title: "BESHY Whisper - Journaling Diario Anónimo",
    description:
      "Transforma tu vida con journaling diario. Escribe susurros anónimos, conecta con otros y construye hábitos de bienestar.",
  },
  robots: IS_STAGING
    ? { index: false, follow: false }
    : {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-video-preview": -1,
          "max-image-preview": "large",
          "max-snippet": -1,
        },
      },
  alternates: {
    canonical: BASE_URL,
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ?? "",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 2,
  userScalable: true,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ECECEC" },
    { media: "(prefers-color-scheme: dark)", color: "#202020" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="BESHY Whisper" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="192x192" href="/icon-192.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="application-name" content="BESHY Whisper" />
        <link rel="icon" type="image/x-icon" href="/logo_pwa.ico" />
        <link rel="manifest" href="/manifest.json" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  ${buildThemeClassScript(`${geist.variable} ${literata.variable}`)}
                  
                  window.addEventListener('load', function() {
                    if ('serviceWorker' in navigator) {
                      setTimeout(function() {
                        navigator.serviceWorker.register('/sw.js', { scope: '/' });
                      }, 2000);
                    }
                  });
                  
                  // Optimized splash screen hiding
                  const hideSplash = () => {
                    const splash = document.getElementById('splash-screen');
                    const main = document.getElementById('main-content');
                    if (splash && main) {
                      splash.style.opacity = '0';
                      setTimeout(() => {
                        splash.style.display = 'none';
                        main.style.opacity = '1';
                      }, 200);
                    }
                  };
                  
                  if (document.readyState === 'complete') {
                    setTimeout(hideSplash, 300);
                  } else {
                    window.onload = () => setTimeout(hideSplash, 300);
                  }
                } catch (e) {
                  console.error('Error applying theme:', e);
                }
              })();
            `
          }}
        />
        <link rel="preload" href="/beshy-logo.svg" as="image" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              :root{--day-bg:#ECECEC;--day-accent:#121212;--night-bg:#202020;--night-accent:#ECECEC;--prompt:#707070}html.day-theme{color-scheme:light!important;background-color:var(--day-bg)!important;color:var(--day-accent)!important}html.day-theme body{background-color:var(--day-bg)!important;color:var(--day-accent)!important}html.night-theme{color-scheme:dark!important;background-color:var(--night-bg)!important;color:var(--night-accent)!important}html.night-theme body{background-color:var(--night-bg)!important;color:var(--night-accent)!important}body{font-family:var(--font-geist),system-ui,sans-serif;margin:0;padding:0}#splash-screen{position:fixed;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;background-color:#202020;transition:opacity .2s ease;z-index:9999}html.day-theme #splash-screen{background-color:#ECECEC}#splash-screen img{width:100px;height:100px;opacity:.9}#main-content{opacity:0;transition:opacity .2s ease}
            `
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <CookieConsentBanner />
        <ReferralCapture />
        <noscript>
          <div style={{ padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
            <p>BESHY Whisper necesita JavaScript para funcionar. Activa JavaScript en tu navegador para continuar.</p>
          </div>
        </noscript>
        <a href="#main-content" className="sr-only-focusable">
          Saltar al contenido principal
        </a>
        <div id="splash-screen" aria-hidden="true">
          <img src="/beshy-logo.svg" alt="" />
        </div>
        <div id="main-content">
          <Providers>
            {children}
          </Providers>
        </div>
      </body>
    </html>
  );
}
