import type { Metadata } from 'next';
import DraftBanner from '@/components/legal/DraftBanner';

export const metadata: Metadata = {
  title: 'Política de Cookies',
  robots: { index: false, follow: false },
};

export default function CookiesPage() {
  return (
    <>
      <h1>Política de Cookies</h1>
      <DraftBanner />

      <h2>Cookies esenciales</h2>
      <p>
        Necesarias para que la app funcione: sesión de usuario (NextAuth), preferencia de tema y
        protección contra ataques (reCAPTCHA). No requieren consentimiento porque no puedes usar
        BESHY Whisper sin ellas.
      </p>

      <h2>Cookies de analítica (opcionales)</h2>
      <p>
        Usamos analítica de uso (Google Analytics y/o similar) para entender qué funciones se
        usan más, únicamente si aceptas el banner de cookies. Puedes cambiar tu decisión en
        cualquier momento borrando los datos del sitio en tu navegador.
      </p>

      <h2>Cómo gestionar tus cookies</h2>
      <p>
        Al entrar por primera vez verás un banner para aceptar o rechazar las cookies no
        esenciales. También puedes bloquearlas desde la configuración de tu navegador.
      </p>
    </>
  );
}
