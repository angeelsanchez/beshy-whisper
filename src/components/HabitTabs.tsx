'use client';

interface HabitTabOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface HabitTabsProps<T extends string> {
  readonly options: readonly HabitTabOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly ariaLabel: string;
  readonly role?: 'tablist' | 'group';
  /** Reparte las pestañas en columnas iguales con texto algo menor: caben 5 en 375 px sin scroll lateral. */
  readonly compact?: boolean;
}

export default function HabitTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'tablist',
  compact = false,
}: HabitTabsProps<T>): React.ReactElement {
  const isTabs = role === 'tablist';

  return (
    <div
      className={compact ? 'grid border-b border-ink/10' : 'flex gap-6 border-b border-ink/10'}
      style={compact ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
      role={role}
      aria-label={ariaLabel}
    >
      {options.map(option => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={isTabs ? 'tab' : undefined}
            aria-selected={isTabs ? active : undefined}
            aria-pressed={isTabs ? undefined : active}
            onClick={() => onChange(option.value)}
            className={`-mb-px border-b-2 py-2.5 transition-colors active:opacity-60 ${compact ? 'truncate text-center text-sm' : 'text-base'} ${
              active ? 'border-ink font-medium text-ink' : 'border-transparent text-ink/70 hover:text-ink'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
