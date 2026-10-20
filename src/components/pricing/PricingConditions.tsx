'use client';

import Link from 'next/link';
import { useIsTwa } from '@/hooks/useIsTwa';
import {
  PLANS,
  RENEWAL_NOTICE_DAYS,
  TRIAL_DAYS,
  WITHDRAWAL_DAYS,
  formatPrice,
  type Plan,
} from '@/lib/pricing';

interface Condition {
  readonly title: string;
  readonly body: string;
}

function priceSummary(plan: Plan): string {
  if (!plan.price) return '';
  const { monthly, semiannual, annual } = plan.price;
  return `${plan.name}: ${formatPrice(monthly)} €/mes, ${formatPrice(semiannual)} € cada 6 meses o ${formatPrice(annual)} €/año`;
}

const PRICE_SUMMARY = PLANS.filter((plan) => plan.price).map(priceSummary).join('; ');

const CONDITIONS: readonly Condition[] = [
  {
    title: 'Prueba gratuita',
    body: `${TRIAL_DAYS} días de Pro sin tarjeta. No se convierte en una suscripción de pago ni se cobra nada al terminar: si no eliges un plan, sigues en Base.`,
  },
  {
    title: 'Precios',
    body: `${PRICE_SUMMARY}. Todos los precios incluyen IVA. No hay otros costes ni cobros por usar la app.`,
  },
  {
    title: 'Modalidades',
    body: 'Mensual, 6 meses o anual, en un único pago por periodo.',
  },
  {
    title: 'Renovación y cancelación',
    body: `Las suscripciones se renuevan automáticamente al final de cada periodo. Te avisamos por email y notificación ${RENEWAL_NOTICE_DAYS} días antes. Cancelas en un clic desde tu perfil, tan fácil como al contratar, y mantienes el plan hasta el final del periodo pagado.`,
  },
  {
    title: 'Derecho de desistimiento',
    body: `Tienes ${WITHDRAWAL_DAYS} días desde la contratación para desistir. Si al pagar pides que el servicio empiece de inmediato, al desistir abonas solo la parte proporcional del tiempo ya disfrutado.`,
  },
  {
    title: 'Si ya tenías Plus',
    body: 'Si te suscribiste a Plus antes de estos precios y límites, mantienes tus condiciones mientras tu suscripción siga activa.',
  },
  {
    title: 'Si bajas de plan',
    body: 'No se borra nada. Los hábitos y manifestaciones por encima del límite de tu plan quedan en solo lectura hasta que reactives los que quieras dentro del límite.',
  },
  {
    title: 'Contacto',
    body: 'Desde tu perfil → Notificaciones → Contacto.',
  },
];

export default function PricingConditions() {
  if (useIsTwa()) return null;

  return (
    <section aria-labelledby="pricing-conditions-title" className="mt-16 max-w-[65ch]">
      <h2 id="pricing-conditions-title" className="text-heading font-semibold mb-4">Condiciones</h2>
      <dl className="text-meta">
        {CONDITIONS.map((condition) => (
          <div key={condition.title} className="border-b border-ink/10 py-3">
            <dt className="font-medium">{condition.title}</dt>
            <dd className="mt-1 text-ink/70">{condition.body}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-meta text-ink/70">
        Este resumen es informativo; los{' '}
        <Link href="/legal/terminos" className="underline underline-offset-4 hover:text-ink">
          Términos y condiciones
        </Link>{' '}
        son el documento contractual.
      </p>
    </section>
  );
}
