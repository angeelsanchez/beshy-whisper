interface Benefit {
  readonly title: string;
  readonly description: string;
}

const benefits: readonly Benefit[] = [
  {
    title: 'Reduce el estrés',
    description:
      'Escribir sobre tus experiencias ayuda a procesar emociones y reducir los niveles de ansiedad.',
  },
  {
    title: 'Mejora la claridad mental',
    description:
      'Poner pensamientos en palabras organiza tu mente, mejora la memoria y facilita la toma de decisiones.',
  },
  {
    title: 'Estimula la creatividad',
    description:
      'La escritura libre activa el pensamiento divergente y la resolución creativa de problemas.',
  },
  {
    title: 'Mejora el descanso',
    description:
      'Escribir antes de dormir libera la mente de preocupaciones y facilita un sueño más reparador.',
  },
  {
    title: 'Fortalece tu bienestar emocional',
    description:
      'La práctica regular de journaling desarrolla autoconocimiento e inteligencia emocional.',
  },
];

export default function BenefitsSection() {
  return (
    <section id="benefits" aria-labelledby="benefits-title" className="bg-canvas py-16 text-ink">
      <div className="mx-auto max-w-[65ch] px-6">
        <h2 id="benefits-title" className="text-heading font-semibold tracking-tight">
          Beneficios del journaling diario
        </h2>
        <p className="mt-2 font-reading text-ink/70">
          Respaldado por investigación en psicología positiva: escribir con regularidad cambia
          cómo piensas.
        </p>

        <ul className="mt-8 border-t border-ink/10">
          {benefits.map((benefit) => (
            <li key={benefit.title} className="border-b border-ink/10 py-5">
              <h3 className="font-semibold">{benefit.title}</h3>
              <p className="mt-1 text-ink/70">{benefit.description}</p>
            </li>
          ))}
        </ul>

        <p className="mt-8 text-meta text-ink/60">
          Solo 15-20 minutos diarios bastan para notar beneficios reales en pocas semanas.
        </p>
      </div>
    </section>
  );
}
