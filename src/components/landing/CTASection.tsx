import Link from 'next/link';
import HideInTwa from '@/components/HideInTwa';

export default function CTASection() {
  return (
    <section id="cta" aria-labelledby="cta-title" className="bg-canvas py-16 text-ink">
      <div className="mx-auto max-w-[65ch] px-6 text-center">
        <h2 id="cta-title" className="text-title font-semibold">
          ¿Listo para empezar?
        </h2>
        <p className="mt-2 font-reading text-ink/70">
          Unos minutos al día. La mayoría nota el cambio de hábito entre las semanas 3 y 9, no
          en 21 días mágicos.
        </p>

        <div className="mt-8 flex flex-col items-center gap-4">
          <Link
            href="/login"
            className="rounded-full bg-ink px-8 py-3 font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
          >
            Crear cuenta gratis
          </Link>
          <Link
            href="/guest"
            className="text-meta text-ink/70 underline underline-offset-4 transition-colors hover:text-ink"
          >
            Probar ahora como invitado
          </Link>
        </div>

        <p className="mt-8 text-meta text-ink/70">
          Sin tarjeta de crédito · Lo esencial gratis para siempre · Tus datos están seguros ·
          Cancelas cuando quieras
        </p>
        <HideInTwa>
          <p className="mt-2 text-meta">
            <Link href="/precios" className="text-ink/70 underline underline-offset-4 hover:text-ink">
              Ver planes y precios
            </Link>
          </p>
        </HideInTwa>
      </div>
    </section>
  );
}
