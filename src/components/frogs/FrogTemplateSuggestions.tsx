'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { FrogBarrier, FrogTemplate } from '@/data/frog-templates';
import { logger } from '@/lib/logger';
import { errorMessage, frogApi } from '@/components/frogs/frog-api';

interface FrogTemplateSuggestionsProps {
  readonly barrier: FrogBarrier;
  readonly onPick: (text: string) => void;
}

export default function FrogTemplateSuggestions({ barrier, onPick }: FrogTemplateSuggestionsProps): React.ReactElement | null {
  const [template, setTemplate] = useState<FrogTemplate | null>(null);

  useEffect(() => {
    let cancelled = false;
    frogApi
      .templates(barrier)
      .then((result) => {
        if (!cancelled) setTemplate(result);
      })
      .catch((error: unknown) => logger.warn('Could not load frog templates', { detail: errorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [barrier]);

  if (!template) return null;

  return (
    <div className="space-y-2">
      <p className="text-meta text-ink/70">{template.hint}</p>
      <ul className="flex flex-wrap gap-2">
        {template.steps.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => onPick(text)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-ink/10 px-3 text-left text-meta text-ink/70 hover:text-ink"
            >
              <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
