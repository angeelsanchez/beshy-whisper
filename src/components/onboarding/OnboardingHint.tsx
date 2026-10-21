'use client';

import Link from 'next/link';
import { useOnboardingHint } from '@/components/onboarding/useOnboardingHint';

interface OnboardingHintProps {
  readonly className?: string;
}

export default function OnboardingHint({ className = '' }: OnboardingHintProps): React.ReactElement | null {
  const { hint, dismiss } = useOnboardingHint();
  if (!hint) return null;

  return (
    <p className={`flex flex-wrap items-center gap-x-3 text-meta text-ink/70 ${className}`}>
      <span>Siguiente paso:</span>
      <Link
        href={hint.href}
        className="inline-flex min-h-[44px] items-center font-medium text-ink underline underline-offset-4 transition-opacity active:opacity-60"
      >
        {hint.text}
      </Link>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Ocultar el siguiente paso por hoy"
        className="min-h-[44px] underline-offset-4 transition-opacity hover:text-ink hover:underline active:opacity-60"
      >
        Ocultar
      </button>
    </p>
  );
}
