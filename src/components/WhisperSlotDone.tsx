'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { getSlotDoneCopy, type WhisperSlot } from '@/lib/whisper-slot';

interface WhisperSlotDoneProps {
  readonly slot: WhisperSlot;
  /** Hora local actual (0-23): decide el texto de la siguiente franja. */
  readonly hour: number;
  /** "Guardado." recién publicado, si viene de publicar ahora mismo. */
  readonly confirmation?: string | null;
  /** Solo si la reflexión semanal sigue libre esta semana. */
  readonly onOpenWeekly?: () => void;
}

const SECONDARY_ACTION =
  'inline-flex min-h-[44px] items-center rounded-full border border-ink/20 px-4 text-meta font-medium text-ink transition-opacity active:opacity-60';

/** Estado tranquilo de Crear cuando la franja actual ya tiene su whisper: sin formulario que luego se rechace. */
export default function WhisperSlotDone({ slot, hour, confirmation, onOpenWeekly }: WhisperSlotDoneProps) {
  const { title, next } = getSlotDoneCopy(slot, hour);

  return (
    <div className="py-4">
      {confirmation && (
        <p role="status" aria-live="polite" className="mb-4 flex items-center gap-2 text-meta font-medium text-ink">
          <Check className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {confirmation}
        </p>
      )}
      <p className="font-reading text-reading text-ink">{title}</p>
      <p className="mt-1 text-meta text-ink/70">{next}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {onOpenWeekly && (
          <button type="button" onClick={onOpenWeekly} className={SECONDARY_ACTION}>
            Reflexión semanal
          </button>
        )}
        <Link href="/habits" className={SECONDARY_ACTION}>
          Ir a Hoy
        </Link>
      </div>
    </div>
  );
}
