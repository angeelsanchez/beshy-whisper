'use client';

import { useMemo } from 'react';
import { getPromptsForFranja } from '@/data/writing-prompts';

interface PromptSuggestionsProps {
  readonly franja: 'DIA' | 'NOCHE';
  readonly onSelect: (text: string) => void;
}

export default function PromptSuggestions({ franja, onSelect }: PromptSuggestionsProps) {
  const prompts = useMemo(() => getPromptsForFranja(franja), [franja]);

  return (
    <div className="mb-3">
      <p className="text-xs opacity-60 mb-2">Prueba con una de estas ideas:</p>
      <div className="flex flex-wrap gap-2">
        {prompts.map((prompt) => (
          <button
            key={prompt.text}
            type="button"
            onClick={() => onSelect(prompt.text)}
            className="text-xs px-3 py-2 rounded-full border transition-all duration-200 min-h-[44px] border-ink/30 hover:bg-ink/10 active:bg-ink/20"
          >
            {prompt.text}
          </button>
        ))}
      </div>
    </div>
  );
}
