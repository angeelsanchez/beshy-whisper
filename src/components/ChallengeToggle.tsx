'use client';

import { Check } from 'lucide-react';
import type { Challenge } from '@/types/challenge';

interface ChallengeToggleProps {
  readonly challenge: Challenge;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

export default function ChallengeToggle({ challenge, checked, onChange }: ChallengeToggleProps) {
  return (
    <label className="flex items-center gap-3 py-2 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ink/60 ${
          checked ? 'bg-ink border-ink text-canvas' : 'border-ink/60'
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
      </span>
      <span className="flex-1 min-w-0 text-meta text-ink/70">
        Participar en: <span className="font-medium text-ink">{challenge.title}</span>
      </span>
    </label>
  );
}
