'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import { getPricingHref } from '@/lib/upgrade';

interface LockedNoteProps {
  readonly message: string;
}

export default function LockedNote({ message }: LockedNoteProps): React.ReactElement {
  const pricingHref = getPricingHref(useIsTwa());

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-ink/70">
      <Lock size={14} strokeWidth={1.5} aria-hidden="true" />
      <span>{message}</span>
      {pricingHref && (
        <Link href={pricingHref} className="inline-flex min-h-[44px] items-center font-medium text-ink underline underline-offset-4">
          Ver planes
        </Link>
      )}
    </p>
  );
}
