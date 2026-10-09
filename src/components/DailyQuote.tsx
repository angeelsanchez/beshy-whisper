'use client';

import { useState, useMemo } from 'react';
import { X } from 'lucide-react';
import { getQuoteOfTheDay } from '@/data/quotes';

function getTodayKey(): string {
  const now = new Date();
  return `quote-dismissed-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function wasDismissedToday(): boolean {
  try {
    return sessionStorage.getItem(getTodayKey()) === 'true';
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    sessionStorage.setItem(getTodayKey(), 'true');
  } catch {
    // Dismissal only lasts for this render when storage is unavailable.
  }
}

export default function DailyQuote() {
  const [dismissed, setDismissed] = useState(() => typeof window !== 'undefined' && wasDismissedToday());

  const quote = useMemo(() => getQuoteOfTheDay(), []);

  const handleDismiss = (): void => {
    setDismissed(true);
    rememberDismissal();
  };

  if (dismissed) return null;

  return (
    <figure className="relative mx-auto my-8 max-w-[65ch] pr-11">
      <blockquote className="font-reading text-reading italic text-ink/70">
        &ldquo;{quote.text}&rdquo;
      </blockquote>
      <figcaption className="mt-2 text-meta text-ink/60">— {quote.author}</figcaption>
      <button
        type="button"
        onClick={handleDismiss}
        className="absolute right-0 top-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-ink/60 transition-opacity hover:text-ink active:opacity-60"
        aria-label="Cerrar frase del día"
      >
        <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
      </button>
    </figure>
  );
}
