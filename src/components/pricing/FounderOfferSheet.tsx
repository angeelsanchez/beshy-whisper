'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import BodyPortal from '@/components/BodyPortal';
import { FIRST_WHISPER_PATH, remainingSlotsLabel } from '@/lib/pricing';

interface FounderOfferSheetProps {
  readonly remaining: number;
  readonly onClose: () => void;
  readonly onPayAnyway: () => void;
}

/**
 * Antes de cobrar a alguien que aún no ha publicado su primer whisper: si
 * paga ahora, ya no puede conseguir la plaza de miembro fundador gratis
 * (ver `getFounderOffer`). La opción por defecto es escribir; pagar sigue a un toque.
 */
export default function FounderOfferSheet({ remaining, onClose, onPayAnyway }: FounderOfferSheetProps) {
  const primaryRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    primaryRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <BodyPortal>
      <>
        <button
          type="button"
          aria-label="Cerrar"
          className="fixed inset-0 z-40 cursor-default bg-ink/40"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="founder-offer-title"
          aria-describedby="founder-offer-body"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-xl bg-field p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink shadow-sheet sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pb-5"
        >
          <div className="flex items-start justify-between gap-4">
            <h2 id="founder-offer-title" className="text-heading font-semibold">
              Todavía puedes ser miembro fundador
            </h2>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="-m-2 p-2 text-ink/70 active:opacity-60">
              <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          <div id="founder-offer-body" className="mt-2 space-y-2 text-sm">
            <p>
              Publica tu primer whisper y tendrás Pro gratis de por vida (
              <span className="tabular-nums">{remainingSlotsLabel(remaining)}</span>).
            </p>
            <p className="text-ink/70">Si pagas ahora, ya no podrás optar a una de esas plazas.</p>
          </div>
          <div className="mt-5 flex flex-col gap-3">
            <Link
              ref={primaryRef}
              href={FIRST_WHISPER_PATH}
              className="block rounded-full bg-ink px-6 py-3 text-center text-sm font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
            >
              Escribir mi primer whisper
            </Link>
            <button
              type="button"
              onClick={onPayAnyway}
              className="py-2 text-sm font-medium text-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
            >
              Pagar igualmente
            </button>
          </div>
        </div>
      </>
    </BodyPortal>
  );
}
