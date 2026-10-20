'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactElement } from 'react';
import type { TownGrowth } from '@/lib/town';
import { fetchGrowth } from '@/components/town/town-api';

interface TownGrowthNoteProps {
  readonly sessionId: string;
}

export function growthMessage(growth: TownGrowth): string {
  const name = growth.name.toLowerCase();
  if (growth.lock) return `Este tiempo queda guardado en tu ${name}. Con Plus se ve en tu pueblo.`;
  if (growth.leveledUp) return `Tu pueblo ha crecido: ${name}, nivel ${growth.levelAfter}.`;
  return `Tu pueblo ha crecido: ${name}.`;
}

/** Línea tras terminar una sesión: qué ha crecido en el pueblo. No sale en modo papel. */
export default function TownGrowthNote({ sessionId }: TownGrowthNoteProps): ReactElement | null {
  const [growth, setGrowth] = useState<TownGrowth | null>(null);

  useEffect(() => {
    let active = true;
    void fetchGrowth(sessionId).then((res) => {
      if (active && res.ok && res.data) setGrowth(res.data.growth);
    });
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (!growth?.visible) return null;

  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink" aria-live="polite">
      <span>{growthMessage(growth)}</span>
      <Link href="/pueblo" className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-4">
        Ver tu pueblo
      </Link>
    </p>
  );
}
