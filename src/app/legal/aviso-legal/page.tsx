import type { Metadata } from 'next';
import DraftBanner from '@/components/legal/DraftBanner';

export const metadata: Metadata = {
  title: 'Aviso Legal',
  robots: { index: false, follow: false },
};

export default function AvisoLegalPage() {
  return (
    <>
      <h1>Aviso Legal</h1>
      <DraftBanner />

      <p>
        En cumplimiento de la Ley 34/2002, de Servicios de la Sociedad de la Información y de
        Comercio Electrónico (LSSI-CE), se informa de los siguientes datos:
      </p>

      <h2>Titular</h2>
      <ul>
        <li>Titular: Carlos Sánchez López</li>
        <li>NIF: [PENDIENTE — completar con el gestor]</li>
        <li>Domicilio: [PENDIENTE]</li>
        <li>Contacto: <a href="/ayuda" className="underline">formulario de Ayuda y contacto</a></li>
        <li>Actividad: prestación de un servicio de journaling y bienestar digital (BESHY Whisper)</li>
      </ul>

      <h2>Objeto</h2>
      <p>
        BESHY Whisper (whisper.beshy.es) es una aplicación web y PWA de journaling anónimo,
        seguimiento de hábitos y comunidad. El acceso y uso del sitio atribuye la condición de
        usuario y supone la aceptación de este aviso legal, de los{' '}
        <a href="/legal/terminos">Términos y Condiciones</a> y de la{' '}
        <a href="/legal/privacidad">Política de Privacidad</a>.
      </p>

      <h2>Propiedad intelectual</h2>
      <p>
        El código, diseño, marca y contenidos propios de BESHY Whisper son titularidad de Carlos
        Sánchez López. Los whispers y demás contenido publicado por cada usuario son de su
        propiedad; al publicarlos concede a BESHY Whisper una licencia para mostrarlos dentro del
        servicio conforme a la configuración de privacidad elegida.
      </p>
    </>
  );
}
