import type { Metadata } from 'next';
import { BASE_URL } from '@/lib/constants';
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

export default function PricingPage() {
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
