'use client';

import { PASSWORD_RULES, getPasswordStrength, type PasswordStrength } from '@/lib/schemas/password';

interface PasswordStrengthIndicatorProps {
  readonly password: string;
}

const STRENGTH_CONFIG: Record<Exclude<PasswordStrength, 'empty'>, { label: string; segments: number; value: number }> = {
  weak: { label: 'Débil', segments: 1, value: 33 },
  medium: { label: 'Media', segments: 2, value: 66 },
  strong: { label: 'Fuerte', segments: 3, value: 100 },
};

const SEGMENT_COUNT = 3;

export default function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  const strength = getPasswordStrength(password);

  if (strength === 'empty') return null;

  const config = STRENGTH_CONFIG[strength];

  return (
    <div aria-live="polite" className="mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <div
          className="flex-1 flex gap-1"
          role="progressbar"
          aria-valuenow={config.value}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Fortaleza de contraseña: ${config.label}`}
        >
          {Array.from({ length: SEGMENT_COUNT }, (_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i < config.segments ? 'bg-ink' : 'bg-ink/10'}`}
            />
          ))}
        </div>
        <span className="text-meta font-medium min-w-[3rem]">{config.label}</span>
      </div>

      <ul className="space-y-1">
        {PASSWORD_RULES.map((rule) => {
          const passes = rule.regex.test(password);
          return (
            <li key={rule.label} className="flex items-center gap-1.5 text-meta">
              <span aria-hidden="true">{passes ? '\u2713' : '\u2022'}</span>
              <span className={passes ? 'text-ink/70' : 'text-ink'}>
                {rule.label}
              </span>
              <span className="sr-only">{passes ? '(cumplido)' : '(pendiente)'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
