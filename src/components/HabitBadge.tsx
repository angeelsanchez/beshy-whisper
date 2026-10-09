'use client';

interface HabitBadgeProps {
  readonly type: 'building' | 'identity';
  readonly size?: 'sm' | 'md';
}

const BADGE_CONTENT = {
  building: {
    label: '21 días',
    title: 'Insignia en construcción: 21 días con 80 % completado',
  },
  identity: {
    label: '90 días',
    title: 'Insignia de identidad: 90 días con 90 % completado',
  },
} as const;

export default function HabitBadge({ type }: HabitBadgeProps): React.ReactElement {
  const { label, title } = BADGE_CONTENT[type];

  return (
    <span className="flex-shrink-0 text-meta font-medium tabular-nums text-ink/70" title={title}>
      {label}
    </span>
  );
}
