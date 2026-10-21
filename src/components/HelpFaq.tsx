'use client';

import Link from 'next/link';
import { useIsTwa } from '@/hooks/useIsTwa';
import { WITHDRAWAL_DAYS } from '@/lib/pricing';
import { SUPPORT_CATEGORY_LABELS } from '@/lib/support-contact';

interface HelpLink {
  readonly href: string;
  readonly label: string;
}

interface HelpItem {
  readonly question: string;
  readonly answer: string;
  readonly links: readonly HelpLink[];
}

interface HelpFaqProps {
  /** Detección del servidor (cookie `bsy_twa`); el cliente la completa con `useIsTwa`. */
  readonly initialTwa: boolean;
}

const PROFILE_LINK: HelpLink = { href: '/profile', label: 'Ir a mi perfil' };
const PRICING_LINK: HelpLink = { href: '/precios', label: 'Planes y precios' };
const TERMS_LINK: HelpLink = { href: '/legal/terminos', label: 'Términos y condiciones' };
const PRIVACY_LINK: HelpLink = { href: '/legal/privacidad', label: 'Política de privacidad' };

const WEB_BILLING: HelpItem = {
  question: '¿Cómo cancelo o cambio mi suscripción?',
  answer:
    'Desde Perfil → Gestionar suscripción, en un clic. Si cancelas, mantienes tu plan hasta el final del periodo pagado y no se borra nada.',
  links: [PROFILE_LINK, PRICING_LINK],
};

const TWA_BILLING: HelpItem = {
  question: '¿Dónde veo mi plan?',
  answer: 'En tu perfil aparece tu plan actual y hasta cuándo está activo.',
  links: [PROFILE_LINK],
};

const COMMON_ITEMS: readonly HelpItem[] = [
  {
    question: `¿Cómo ejerzo el desistimiento (${WITHDRAWAL_DAYS} días)?`,
    answer: `Tienes ${WITHDRAWAL_DAYS} días desde la contratación. Escríbenos abajo con el tema «${SUPPORT_CATEGORY_LABELS.withdrawal}», a ser posible con tu sesión iniciada. Si pediste que el servicio empezara de inmediato, se descuenta solo la parte proporcional del tiempo ya disfrutado.`,
    links: [TERMS_LINK],
  },
  {
    question: 'Tengo una duda con un cobro',
    answer: `Escríbenos con el tema «${SUPPORT_CATEGORY_LABELS.billing}» e indica la fecha y el importe del cobro.`,
    links: [],
  },
  {
    question: '¿Cómo descargo mis datos?',
    answer: 'Desde Perfil → Descargar mis datos. Recibes un archivo JSON con todo lo tuyo. Es gratis en todos los planes.',
    links: [PROFILE_LINK, PRIVACY_LINK],
  },
  {
    question: '¿Cómo elimino mi cuenta?',
    answer: 'Desde Perfil → Privacidad → Eliminar mi cuenta. Te pedimos confirmarlo antes de borrarla.',
    links: [PROFILE_LINK],
  },
];

export function getHelpItems(inTwa: boolean): readonly HelpItem[] {
  return [inTwa ? TWA_BILLING : WEB_BILLING, ...COMMON_ITEMS];
}

export default function HelpFaq({ initialTwa }: HelpFaqProps): React.JSX.Element {
  const clientTwa = useIsTwa();
  const items = getHelpItems(initialTwa || clientTwa);

  return (
    <dl>
      {items.map((item) => (
        <div key={item.question} className="border-b border-ink/10 py-4">
          <dt className="font-medium">{item.question}</dt>
          <dd className="mt-1 text-ink/70">
            <p>{item.answer}</p>
            {item.links.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta">
                {item.links.map((link) => (
                  <Link key={link.href} href={link.href} className="text-ink underline underline-offset-4">
                    {link.label}
                  </Link>
                ))}
              </p>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
