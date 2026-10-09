'use client';

type FeedFilterValue = 'all' | 'following';

interface FeedFilterProps {
  filter: FeedFilterValue;
  onFilterChange: (filter: FeedFilterValue) => void;
  isAuthenticated: boolean;
}

const OPTIONS: ReadonlyArray<{ readonly value: FeedFilterValue; readonly label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'following', label: 'Siguiendo' },
];

export default function FeedFilter({ filter, onFilterChange, isAuthenticated }: FeedFilterProps) {
  if (!isAuthenticated) return null;

  return (
    <div role="group" aria-label="Filtrar whispers" className="flex gap-5 border-b border-ink/10">
      {OPTIONS.map(({ value, label }) => {
        const isActive = filter === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => onFilterChange(value)}
            aria-pressed={isActive}
            className={`-mb-px min-h-11 border-b-2 text-base transition-colors duration-150 active:opacity-60 ${
              isActive
                ? 'border-ink font-medium text-ink'
                : 'border-transparent text-ink/70 hover:text-ink'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
