import type { FrogStatus } from '@/lib/frogs';

const NOTES: Readonly<Record<FrogStatus, string>> = {
  pending: 'Empieza por aquí. Solo son dos minutos.',
  first_step: 'Primer paso hecho. Eso ya cuenta como victoria.',
  done: 'Sapo comido.',
};

export default function FirstStepNote({ status }: { readonly status: FrogStatus }): React.ReactElement {
  return <p className="text-meta text-ink/70">{NOTES[status]}</p>;
}
