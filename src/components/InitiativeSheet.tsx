'use client';

import { useMemo, useRef } from 'react';
import BodyPortal from '@/components/BodyPortal';
import { X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface InitiativeSheetProps {
  readonly title: string;
  readonly titleId: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

export default function InitiativeSheet({
  title,
  titleId,
  onClose,
  children,
}: InitiativeSheetProps): React.ReactElement {
  const sheetRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // useFocusTrap re-runs (and steals focus) whenever its options object changes identity.
  const trapOptions = useMemo(() => ({ isActive: true, onClose: () => onCloseRef.current() }), []);
  useFocusTrap(sheetRef, trapOptions);
  const sheet = (
    <>
      <div className="fixed inset-0 z-[60] bg-ink/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 z-[61] mx-auto flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-xl bg-field text-ink shadow-sheet sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
          <h2 id={titleId} className="text-heading font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 items-center justify-center text-ink transition-opacity active:opacity-60"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] pt-4">
          {children}
        </div>
      </div>
    </>
  );

  return <BodyPortal>{sheet}</BodyPortal>;
}
