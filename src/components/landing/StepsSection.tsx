interface Step {
  readonly title: string;
  readonly description: string;
  readonly duration: string;
}

const steps: readonly Step[] = [
  {
    title: 'Escribe tu susurro',
    description:
      'Recibe prompts según la hora del día y reflexiona con preguntas que te invitan a explorar tus pensamientos.',
    duration: '5-10 min',
  },
  {
    title: 'Personaliza y comparte',
    description:
      'Exporta como imagen y comparte donde quieras. Mantén privados los pensamientos más íntimos.',
    duration: '2-3 min',
  },
  {
    title: 'Conecta y crece',
    description:
      'Interactúa con la comunidad y descubre cómo otros ven el mundo. Construye conexiones significativas.',
    duration: '5-15 min',
  },
];

export default function StepsSection() {
  return (
    <section id="steps" aria-labelledby="steps-title" className="bg-canvas py-16 text-ink">
      <div className="mx-auto max-w-[65ch] px-6">
        <h2 id="steps-title" className="text-heading font-semibold tracking-tight">
          Tu rutina diaria en 3 pasos
        </h2>
        <p className="mt-2 font-reading text-ink/70">
          Diseñado para ser simple y formar un hábito duradero.
        </p>

        <ol className="mt-8 border-t border-ink/10">
          {steps.map((step, index) => (
            <li key={step.title} className="border-b border-ink/10 py-5">
              <h3 className="font-semibold">
                <span className="tabular-nums">{index + 1}.</span> {step.title}
              </h3>
              <p className="mt-1 text-ink/70">{step.description}</p>
              <p className="mt-1 text-meta text-ink/60 tabular-nums">{step.duration}</p>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-meta text-ink/60">
          En total, unos 12-28 minutos al día.
        </p>
      </div>
    </section>
  );
}
