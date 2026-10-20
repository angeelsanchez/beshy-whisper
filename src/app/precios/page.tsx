import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { BASE_URL } from '@/lib/constants';
import { TWA_COOKIE_NAME, isTwaCookieValue } from '@/lib/twa';
import { TWA_PLANS_TITLE } from '@/lib/upgrade';
import PlanStatusCard from '@/components/PlanStatusCard';
import PricingTable from '@/components/pricing/PricingTable';
import FoundersBanner from '@/components/pricing/FoundersBanner';

export const metadata: Metadata = {
  title: 'Precios',
  description:
    'Planes de BESHY Whisper: escribir, la comunidad y el foco siempre gratis; más hábitos, partners y estadísticas de 12 meses desde 5,99€/mes (IVA incluido). Prueba Pro 14 días sin tarjeta.',
  alternates: {
    canonical: `${BASE_URL}/precios`,
  },
};

function TwaPricingPage({ signedIn }: { readonly signedIn: boolean }) {
  return (
    <div className="min-h-screen bg-canvas text-ink py-16">
      <div className="max-w-[65ch] mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-title font-semibold tracking-tight mb-4">{TWA_PLANS_TITLE}</h1>
        {signedIn && <PlanStatusCard showDataExport={false} />}
      </div>
    </div>
  );
}

export default async function PricingPage() {
  const cookieStore = await cookies();
  if (isTwaCookieValue(cookieStore.get(TWA_COOKIE_NAME)?.value)) {
    const session = await getServerSession(authOptions);
    return <TwaPricingPage signedIn={Boolean(session?.user?.id)} />;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-6">
          <h1 className="text-title font-semibold tracking-tight mb-4">
            Una red social productiva, no una máquina de dopamina
          </h1>
          <p className="font-reading text-ink/70 max-w-[65ch] mx-auto">
            Escribir, la comunidad, tu racha y el foco son gratis siempre. Pagas solo si quieres
            más profundidad: más hábitos y partners, estadísticas de todo un año, tu sapo dividido
            en pasos o crear tus propias iniciativas.
          </p>
        </div>

        <FoundersBanner />
        <PricingTable />
      </div>
    </div>
  );
}
