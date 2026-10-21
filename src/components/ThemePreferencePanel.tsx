'use client';

import { useTheme } from '@/context/ThemeContext';
import { THEME_PREFERENCE_OPTIONS } from '@/lib/theme';

const OPTION_BASE =
  'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full px-4 text-sm font-medium transition-colors active:opacity-60';

export default function ThemePreferencePanel(): React.ReactElement {
  const { theme, actualTheme, setTheme } = useTheme();
  const hint =
    theme === 'auto'
      ? `Cambia según la hora. Ahora: ${actualTheme === 'day' ? 'día' : 'noche'}.`
      : 'Se mantiene fijo hasta que lo cambies.';

  return (
    <section aria-labelledby="theme-preference-title" className="space-y-3">
      <h2 id="theme-preference-title" className="text-heading font-semibold">
        Tema
      </h2>
      <div role="radiogroup" aria-labelledby="theme-preference-title" className="flex gap-2 rounded-full bg-field p-1">
        {THEME_PREFERENCE_OPTIONS.map(({ value, label }) => {
          const selected = theme === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setTheme(value)}
              className={`${OPTION_BASE} ${selected ? 'bg-ink text-canvas' : 'text-ink/70 hover:text-ink'}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="text-meta text-ink/70">{hint}</p>
    </section>
  );
}
