'use client';

import { useRef, useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { FulfilledManifestation } from '@/hooks/useManifestations';

interface ManifestationCelebrationModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly manifestation: FulfilledManifestation | null;
  readonly onShare: (manifestation: FulfilledManifestation) => void;
}

export default function ManifestationCelebrationModal({
  isOpen,
  onClose,
  manifestation,
  onShare,
}: ManifestationCelebrationModalProps): React.ReactElement | null {
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, { isActive: isOpen, onClose });

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || !manifestation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
    >
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />

      <div ref={modalRef} className="relative w-full max-w-md rounded-xl bg-field p-6 shadow-sheet">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-ink/70 transition-opacity hover:text-ink active:opacity-60"
          aria-label="Cerrar"
        >
          <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
        </button>

        <h2 id="celebration-title" className="flex items-center gap-2 pr-10 text-heading font-semibold text-ink">
          <Check className="h-5 w-5 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
          Manifestación cumplida.
        </h2>

        <p className="mt-4 font-reading text-reading text-ink">&ldquo;{manifestation.content}&rdquo;</p>
        <p className="mt-2 text-meta tabular-nums text-ink/70">
          {manifestation.daysManifesting} días manifestando · {manifestation.reaffirmationCount} reafirmaciones
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => onShare(manifestation)}
            className="min-h-[44px] w-full rounded-lg bg-ink font-medium text-canvas transition-opacity active:opacity-60"
          >
            Compartir mi logro
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-lg border border-ink/10 font-medium text-ink transition-opacity active:opacity-60"
          >
            Guardar en privado
          </button>
        </div>
      </div>
    </div>
  );
}
