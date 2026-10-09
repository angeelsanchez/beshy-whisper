'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface Memory {
  readonly excerpt: string;
  readonly ago: string;
}

interface PeakEndMemoryProps {
  readonly onClose: () => void;
}

function parseMemory(payload: unknown): Memory | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const memory = (payload as { memory?: unknown }).memory;
  if (typeof memory !== 'object' || memory === null) return null;
  const { excerpt, ago } = memory as Record<string, unknown>;
  return typeof excerpt === 'string' && typeof ago === 'string' ? { excerpt, ago } : null;
}

export default function PeakEndMemory({ onClose }: PeakEndMemoryProps) {
  const [memory, setMemory] = useState<Memory | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/posts/memory-line', { signal: controller.signal })
      .then(res => (res.ok ? res.json() : null))
      .then(payload => setMemory(parseMemory(payload)))
      .catch(() => setMemory(null));
    return () => controller.abort();
  }, []);

  if (!memory) return null;

  return (
    <figure
      data-testid="peak-end-memory"
      className="relative mb-6 max-w-[65ch] border-t border-ink/10 pt-4 pr-11"
    >
      <figcaption className="mb-1 text-meta text-ink/70">De tu diario, {memory.ago}</figcaption>
      <blockquote className="font-reading text-reading italic text-ink/70">“{memory.excerpt}”</blockquote>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar recuerdo"
        className="absolute right-0 top-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-ink/70 transition-opacity hover:text-ink active:opacity-60"
      >
        <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
      </button>
    </figure>
  );
}
