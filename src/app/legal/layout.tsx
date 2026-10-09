import type { ReactNode } from 'react';
import Link from 'next/link';

export default function LegalLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="min-h-screen bg-canvas text-ink py-16">
      <div className="max-w-[65ch] mx-auto px-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-meta text-ink/70 underline underline-offset-4 hover:text-ink">
          ← Volver a BESHY Whisper
        </Link>
        <article className="mt-6 [&_h1]:text-title [&_h1]:font-semibold [&_h1]:mb-2 [&_h2]:text-heading [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-3 [&_p]:text-ink/70 [&_p]:mb-4 [&_li]:text-ink/70 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_ul]:mb-4 [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </article>
      </div>
    </div>
  );
}
