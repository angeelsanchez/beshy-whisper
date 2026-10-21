'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import SupportForm from '@/components/SupportForm';
import { SUPPORT_PAGE_PATH } from '@/lib/support-contact';

interface ContactFormProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export default function ContactForm({ isOpen, onClose }: ContactFormProps): React.JSX.Element | null {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-title"
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-ink/10 bg-canvas text-ink shadow-sheet"
      >
        <div className="flex items-center justify-between border-b border-ink/10 p-5">
          <h2 id="contact-title" className="text-heading font-semibold">Contactar soporte</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          <SupportForm />
        </div>

        <div className="border-t border-ink/10 p-5 text-center text-meta text-ink/70">
          Respuestas rápidas sobre pagos, desistimiento y tus datos en{' '}
          <Link href={SUPPORT_PAGE_PATH} className="text-ink underline underline-offset-4">
            Ayuda
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
