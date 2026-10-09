'use client';

import { MOOD_OPTIONS, type Mood } from '@/types/mood';
import AppIcon from '@/components/AppIcon';

interface MoodSelectorProps {
  readonly selected: Mood | null;
  readonly onChange: (mood: Mood | null) => void;
}

export default function MoodSelector({ selected, onChange }: MoodSelectorProps) {
  const handleSelect = (mood: Mood): void => {
    onChange(selected === mood ? null : mood);
  };

  return (
    <div className="mb-4">
      <p className="text-meta text-ink/70 mb-2">¿Cómo te sientes?</p>
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
        {MOOD_OPTIONS.map((option) => {
          const isSelected = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handleSelect(option.value)}
              className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 min-h-[44px] transition-colors active:opacity-60 ${
                isSelected ? 'bg-ink text-canvas' : 'text-ink/70 hover:text-ink'
              }`}
              aria-label={option.label}
              aria-pressed={isSelected}
            >
              <AppIcon identifier={option.value} type="mood" className="w-5 h-5" strokeWidth={1.5} />
              <span className="text-meta leading-tight">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
