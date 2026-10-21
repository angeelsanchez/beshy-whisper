import type { Metadata } from 'next';
import DraftBanner from '@/components/legal/DraftBanner';

export const metadata: Metadata = {
  title: 'Política de Privacidad',
  robots: { index: false, follow: false },
};

export default function PrivacidadPage() {
  return (
    <>
      <h1>Política de Privacidad</h1>
      <DraftBanner />

      <p>
        Esta política describe cómo BESHY Whisper trata tus datos personales conforme al RGPD y
        la LOPDGDD.
      </p>

      <h2>Responsable del tratamiento</h2>
      <p>Carlos Sánchez López — datos de contacto en el <a href="/legal/aviso-legal">Aviso Legal</a>.</p>

      <h2>Datos que tratamos</h2>
      <ul>
        <li>Datos de cuenta: email, alias, nombre, foto de perfil, bio</li>
        <li>Contenido que publicas: whispers, hábitos, objetivos, mensajes directos</li>
        <li>Datos técnicos: dirección IP (rate limiting y seguridad), token de push notifications</li>
        <li>Datos de pago: gestionados directamente por nuestra pasarela de pago (Stripe); no
          almacenamos números de tarjeta en nuestros servidores</li>
      </ul>

      <h2>Encargados del tratamiento</h2>
      <ul>
        <li>Supabase (base de datos y almacenamiento) — [PENDIENTE: confirmar región del proyecto]</li>
        <li>Stripe (procesamiento de pagos y facturación)</li>
        <li>Sentry (registro de errores técnicos)</li>
        <li>Analítica de uso (Google Analytics y/o similar, solo con tu consentimiento)</li>
      </ul>

      <h2>Base legal y finalidad</h2>
      <p>
        Ejecución del contrato (prestar el servicio y gestionar tu suscripción), interés legítimo
        (seguridad, prevención de abuso) y consentimiento (analítica y cookies no esenciales, que
        puedes retirar en cualquier momento desde el <a href="/legal/cookies">banner de cookies</a>).
      </p>

      <h2>Tus derechos</h2>
      <p>
        Puedes ejercer tus derechos de acceso, rectificación, supresión, portabilidad, limitación
        y oposición escribiendo desde <a href="/ayuda" className="underline">Ayuda y contacto</a> (categoría «Privacidad»). También puedes eliminar tu
        cuenta y tus datos desde tu perfil.
      </p>

      <h2>Conservación</h2>
      <p>
        Conservamos tus datos mientras tu cuenta esté activa. Si la eliminas, tus datos se borran
        salvo obligación legal de conservación (p. ej. facturación).
      </p>
    </>
  );
}
