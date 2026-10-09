interface Feature {
  readonly title: string;
  readonly description: string;
}

const features: readonly Feature[] = [
  {
    title: 'Journaling inteligente',
    description: 'Prompts automáticos que se adaptan a tu momento del día.',
  },
  {
    title: 'Modo día y noche',
    description: 'Una experiencia visual que cambia según la hora del día.',
  },
  {
    title: 'Comparte tus pensamientos',
    description: 'Exporta y comparte tus reflexiones como imágenes personalizables.',
  },
  {
    title: 'Comunidad tranquila',
    description: 'Conecta con otros a través de likes y follows, sin ruido.',
  },
];

export default function FeaturesSection() {
  return (
    <section id="features" aria-labelledby="features-title" className="bg-canvas py-16 text-ink">
      <div className="mx-auto max-w-[65ch] px-6">
        <h2 id="features-title" className="text-heading font-semibold tracking-tight">
          Cómo funciona Beshy Whisper
        </h2>
        <p className="mt-2 font-reading text-ink/70">
          Una experiencia de journaling que se adapta a tu ritmo natural.
        </p>

        <ul className="mt-8 border-t border-ink/10">
          {features.map((feature) => (
            <li key={feature.title} className="border-b border-ink/10 py-5">
              <h3 className="font-semibold">{feature.title}</h3>
              <p className="mt-1 text-ink/70">{feature.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
