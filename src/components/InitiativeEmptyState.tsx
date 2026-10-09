'use client';

interface InitiativeEmptyStateProps {
  readonly type: 'joined' | 'discover' | 'all';
}

const MESSAGES: Record<InitiativeEmptyStateProps['type'], string> = {
  joined: 'Aún no te has unido a ninguna iniciativa. Explora las disponibles y únete a una.',
  discover: 'No hay más iniciativas disponibles: ya estás en todas las activas.',
  all: 'No hay iniciativas comunitarias por ahora.',
};

export default function InitiativeEmptyState({
  type,
}: InitiativeEmptyStateProps): React.ReactElement {
  return (
    <div className="py-8 px-4 text-center">
      <p className="text-sm text-ink/70">{MESSAGES[type]}</p>
    </div>
  );
}
