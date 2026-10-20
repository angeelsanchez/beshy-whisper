import Link from 'next/link';
import { Lock } from 'lucide-react';

interface LockedNoteProps {
  readonly message: string;
}

export default function LockedNote({ message }: LockedNoteProps): React.ReactElement {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-ink/70">
      <Lock size={14} strokeWidth={1.5} aria-hidden="true" />
      <span>{message}</span>
      <Link href="/precios" className="inline-flex min-h-[44px] items-center font-medium text-ink underline underline-offset-4">
        Ver planes
      </Link>
    </p>
  );
}
