import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { BASE_URL } from '@/lib/constants';
import { TWA_COOKIE_NAME, isTwaCookieValue } from '@/lib/twa';
import HelpFaq from '@/components/HelpFaq';
import SupportForm from '@/components/SupportForm';

export const metadata: Metadata = {
  title: 'Ayuda y contacto',
  description:
    'Cómo cancelar tu suscripción, ejercer el desistimiento, descargar tus datos o eliminar tu cuenta en BESHY Whisper, y un formulario para escribirnos.',
  alternates: {
    canonical: `${BASE_URL}/ayuda`,
  },
};

export default async function HelpPage(): Promise<React.JSX.Element> {
  const cookieStore = await cookies();
  const initialTwa = isTwaCookieValue(cookieStore.get(TWA_COOKIE_NAME)?.value);

  return (
    <div className="min-h-screen bg-canvas py-16 text-ink">
      <div className="mx-auto max-w-[65ch] px-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-meta text-ink/70 underline underline-offset-4 hover:text-ink">
          ← Volver a BESHY Whisper
        </Link>

        <h1 className="mt-6 text-title font-semibold tracking-tight">Ayuda y contacto</h1>
        <p className="mt-2 text-ink/70">Respuestas rápidas a lo más habitual. Si no encuentras la tuya, escríbenos.</p>

        <section aria-labelledby="help-faq-title" className="mt-10">
          <h2 id="help-faq-title" className="mb-2 text-heading font-semibold">Preguntas frecuentes</h2>
          <HelpFaq initialTwa={initialTwa} />
        </section>

        <section id="contacto" aria-labelledby="help-contact-title" className="mt-12">
          <h2 id="help-contact-title" className="mb-4 text-heading font-semibold">Escríbenos</h2>
          <div className="rounded-xl bg-field p-5">
            <SupportForm />
          </div>
        </section>
      </div>
    </div>
  );
}
