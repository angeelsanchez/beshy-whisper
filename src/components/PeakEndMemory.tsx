'use client';

import { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';

interface Memory {
  readonly excerpt: string;
  readonly ago: string;
}

interface PeakEndMemoryProps {
  readonly isDay: boolean;
  readonly onClose: () => void;
}

function parseMemory(payload: unknown): Memory | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const memory = (payload as { memory?: unknown }).memory;
  if (typeof memory !== 'object' || memory === null) return null;
  const { excerpt, ago } = memory as Record<string, unknown>;
  return typeof excerpt === 'string' && typeof ago === 'string' ? { excerpt, ago } : null;
}

export default function PeakEndMemory({ isDay, onClose }: PeakEndMemoryProps) {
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
      className={`relative mb-4 rounded-lg border px-4 py-3 pr-10 ${
        isDay ? 'border-[#4A2E1B]/15 bg-[#4A2E1B]/5 text-[#4A2E1B]' : 'border-[#F5F0E1]/15 bg-[#F5F0E1]/5 text-[#F5F0E1]'
      }`}
    >
      <figcaption className="flex items-center gap-1.5 text-xs opacity-70 mb-1">
        <BookOpen className="w-3.5 h-3.5" strokeWidth={2} />
        De tu diario, {memory.ago}
      </figcaption>
      <blockquote className="text-sm italic">“{memory.excerpt}”</blockquote>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar recuerdo"
        className="absolute top-2 right-2 p-1 opacity-60 hover:opacity-100"
      >
        <X className="w-4 h-4" strokeWidth={2} />
      </button>
    </figure>
  );
}
