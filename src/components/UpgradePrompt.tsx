'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import BodyPortal from '@/components/BodyPortal';
import { X } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import { DEFAULT_UPGRADE_MESSAGE, TWA_UPGRADE_MESSAGE, getPricingHref } from '@/lib/upgrade';

interface UpgradePromptProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Texto del servidor (`error` del 403 `upgradeRequired`). */
  readonly message?: string;
  /** Titular que dice qué ha pasado (p. ej. un cupo alcanzado) en vez del genérico "Esta función es de Plus/Pro". */
  readonly title?: string;
  /** Sustituye a "Ahora no" (p. ej. "Guardar como borrador"); cerrar sigue disponible con la X. */
  readonly secondaryAction?: { readonly label: string; readonly onClick: () => void };
}

/**
 * Hoja "Esta función es de Plus/Pro" para cuando una ruta responde 403 con
 * `upgradeRequired: true`. Uso: `if (await isUpgradeRequired(res))` →
 * `setUpgrade(getUpgradeMessage(await res.json()))` → `<UpgradePrompt open … />`.
 * Dentro de la TWA (política de pagos de Play) solo avisa y se cierra: sin enlace ni texto del servidor.
 */
export default function UpgradePrompt({ open, onClose, message, title, secondaryAction }: UpgradePromptProps) {
  const pricingHref = getPricingHref(useIsTwa());
  const linkRef = useRef<HTMLAnchorElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    (linkRef.current ?? closeRef.current)?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <BodyPortal>
    <>
      <button
        type="button"
        aria-label="Cerrar"
        className="fixed inset-0 z-40 bg-ink/40 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-prompt-title"
        className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-xl bg-field p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink shadow-sheet sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pb-5"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="upgrade-prompt-title" className="text-heading font-semibold">
            {title ?? (pricingHref ? 'Esta función es de Plus/Pro' : TWA_UPGRADE_MESSAGE)}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="-m-2 p-2 text-ink/70 active:opacity-60"
          >
            <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        {pricingHref && <p className="mt-2 text-sm text-ink/70">{message ?? DEFAULT_UPGRADE_MESSAGE}</p>}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row-reverse sm:items-center">
          {pricingHref && (
            <Link
              ref={linkRef}
              href={pricingHref}
              className="block rounded-full bg-ink px-6 py-3 text-center text-sm font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
            >
              Ver planes
            </Link>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={secondaryAction?.onClick ?? onClose}
            className="py-2 text-sm font-medium text-ink underline-offset-4 active:opacity-60"
          >
            {secondaryAction?.label ?? (pricingHref ? 'Ahora no' : 'Cerrar')}
          </button>
        </div>
      </div>
    </>
    </BodyPortal>
  );
}
