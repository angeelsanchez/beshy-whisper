'use client';

import { useEffect, useState } from 'react';
import { foundersRemaining, foundersStatusSchema, type FoundersStatus } from '@/lib/pricing';
import { logger } from '@/lib/logger';
import { useIsTwa } from '@/hooks/useIsTwa';

async function fetchFoundersStatus(): Promise<FoundersStatus | null> {
  try {
    const res = await fetch('/api/billing/founders');
    if (!res.ok) return null;
    const parsed = foundersStatusSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch (err) {
    logger.warn('Founders status unavailable', { detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

export default function FoundersBanner() {
  const isTwa = useIsTwa();
  const [status, setStatus] = useState<FoundersStatus | null>(null);

  useEffect(() => {
    let active = true;
    void fetchFoundersStatus().then((result) => {
      if (active) setStatus(result);
    });
    return () => {
      active = false;
    };
  }, []);

  if (isTwa || !status?.enabled) return null;
  const remaining = foundersRemaining(status);
  if (remaining === 0) return null;

  return (
    <div className="mx-auto mb-12 max-w-2xl border-y border-ink/10 py-5 text-center">
      <p className="font-semibold">
        Fundadores: quedan <span className="tabular-nums">{remaining} de {status.cap}</span> plazas
      </p>
      <p className="mt-1 text-meta text-ink/70">
        Las primeras {status.cap} personas en activar su cuenta (publicar su primer whisper) consiguen Pro gratis de por vida.
      </p>
    </div>
  );
}
