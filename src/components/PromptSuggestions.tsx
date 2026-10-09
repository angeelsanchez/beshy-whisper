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
    <div className="mb-4">
      <p className="text-meta text-ink/60 mb-2">Prueba con una de estas ideas</p>
      <div className="flex flex-wrap gap-2">
        {prompts.map((prompt) => (
          <button
            key={prompt.text}
            type="button"
            onClick={() => onSelect(prompt.text)}
            className="text-meta text-ink/70 px-3 py-2 rounded-full border border-ink/10 min-h-[44px] text-left transition-colors hover:text-ink active:opacity-60"
          >
            {prompt.text}
          </button>
        ))}
      </div>
    </div>
  );
}
