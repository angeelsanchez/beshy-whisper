'use client';

interface FeedFilterProps {
  filter: 'all' | 'following';
  onFilterChange: (filter: 'all' | 'following') => void;
  isAuthenticated: boolean;
}

export default function FeedFilter({ filter, onFilterChange, isAuthenticated }: FeedFilterProps) {
  if (!isAuthenticated) return null;

  return (
    <div className="flex gap-2 mb-6 p-1 rounded-lg bg-ink/5">
      <button
        onClick={() => onFilterChange('all')}
        className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-200 ${
          filter === 'all'
            ? 'shadow-sm bg-ink text-canvas'
            : 'text-ink hover:bg-ink/10'
        }`}
      >
        Todos
      </button>
      <button
        onClick={() => onFilterChange('following')}
        className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-200 ${
          filter === 'following'
            ? 'shadow-sm bg-ink text-canvas'
            : 'text-ink hover:bg-ink/10'
        }`}
      >
        Siguiendo
      </button>
    </div>
  );
}
