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
      <p className="text-sm font-medium mb-2">¿Cómo te sientes?</p>
      <div className="grid grid-cols-4 gap-2">
        {MOOD_OPTIONS.map((option) => {
          const isSelected = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handleSelect(option.value)}
              className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-all duration-200 min-h-[44px] ${
                isSelected
                  ? 'ring-2 bg-ink/20 ring-ink/40'
                  : 'hover:bg-ink/5'
              }`}
              aria-label={option.label}
              aria-pressed={isSelected}
            >
              <AppIcon identifier={option.value} type="mood" className="w-5 h-5" color={option.color} />
              <span className="text-[10px] leading-tight opacity-70">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
