import type { Metadata } from 'next';
import DraftBanner from '@/components/legal/DraftBanner';
import { PLANS, TRIAL_DAYS, FOUNDERS_CAP } from '@/lib/pricing';

export const metadata: Metadata = {
  title: 'Términos y Condiciones',
  robots: { index: false, follow: false },
};

export default function TerminosPage() {
  return (
    <>
      <h1>Términos y Condiciones</h1>
      <DraftBanner />

      <h2>1. El servicio</h2>
      <p>
        BESHY Whisper ofrece un plan Base gratuito y planes de pago ({PLANS.slice(1).map((p) => p.name).join(' y ')})
        con funciones adicionales, descritos en <a href="/precios">/precios</a>. Los precios
        mostrados incluyen IVA.
      </p>

      <h2>2. Prueba gratuita</h2>
      <p>
        Al activar tu cuenta accedes a {TRIAL_DAYS} días de prueba del plan Pro sin necesidad de
        tarjeta de crédito. Al finalizar el periodo de prueba, si no contratas un plan de pago tu
        cuenta pasa automáticamente al plan Base, sin ningún cargo.
      </p>

      <h2>3. Suscripción y renovación automática</h2>
      <p>
        Las suscripciones de pago se renuevan automáticamente al final de cada periodo
        (mensual, semestral o anual) salvo cancelación previa. Te avisaremos con al menos 15 días
        de antelación antes de cada cobro de renovación, indicando fecha e importe, conforme a la
        Ley 10/2025 de Servicios de Atención a la Clientela. Puedes cancelar en cualquier momento
        desde tu perfil; la baja es tan sencilla como el alta.
      </p>

      <h2>4. Derecho de desistimiento</h2>
      <p>
        Como consumidor, dispones de 14 días naturales desde la contratación para desistir sin
        justificar el motivo y sin coste, con reembolso íntegro. Al iniciar el pago reconoces y
        aceptas expresamente que el servicio comienza a prestarse de inmediato.
      </p>

      <h2>5. Programa de fundadores</h2>
      <p>
        Las primeras {FOUNDERS_CAP} personas en activar su cuenta tras el relanzamiento obtienen
        acceso al plan Pro de forma gratuita y permanente (&quot;de por vida&quot;), entendido como mientras
        el servicio BESHY Whisper exista y ofrezca un plan Pro o equivalente funcional. Este cupo
        puede ampliarse a discreción de BESHY Whisper.
      </p>

      <h2>6. Cuenta y edad mínima</h2>
      <p>
        El registro requiere ser mayor de 16 años (edad mínima para el consentimiento al
        tratamiento de datos en España). Eres responsable de mantener la confidencialidad de tus
        credenciales.
      </p>

      <h2>7. Modificaciones</h2>
      <p>
        Podemos actualizar estos términos o los precios; los cambios no afectan a periodos ya
        contratados y se notificarán con antelación razonable. Si reducimos lo que incluye un
        plan, quien ya esté suscrito conserva las condiciones con las que contrató mientras su
        suscripción siga activa.
      </p>
    </>
  );
}
