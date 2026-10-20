'use client';

import { useState } from 'react';
import InitiativeSheet from '@/components/InitiativeSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';
import { FOCUS_NOTE_MAX_LENGTH_UI, formatMinutes } from '@/components/focus/focus-ui';
import type { FocusNoteSubmit } from '@/components/focus/useFocusSession';
import TownGrowthNote from '@/components/town/TownGrowthNote';

interface FocusFinishSheetProps {
  readonly session: FocusSessionView;
  readonly capReached: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSubmit: (data: FocusNoteSubmit) => void;
  readonly onClose: () => void;
}

export default function FocusFinishSheet({
  session,
  capReached,
  busy,
  error,
  onSubmit,
  onClose,
}: FocusFinishSheetProps): React.ReactElement {
  const [note, setNote] = useState('');
  const [publish, setPublish] = useState(false);
  const trimmed = note.trim();

  return (
    <InitiativeSheet title="¿Qué has construido?" titleId="focus-finish-title" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-ink/70">
          {session.validMinutes > 0
            ? `${formatMinutes(session.validMinutes)} de foco.`
            : 'Menos de un minuto: esta vez no suma.'}
          {capReached && ' Has llegado al tope de hoy; lo que pase de ahí no suma.'}
        </p>
        {session.validMinutes > 0 && <TownGrowthNote sessionId={session.id} />}

        <label className="block">
          <span className="sr-only">¿Qué has construido?</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={FOCUS_NOTE_MAX_LENGTH_UI}
            rows={3}
            placeholder="Una línea sobre lo que has hecho"
            className="w-full resize-none rounded-lg border border-ink/10 bg-field p-3 font-reading text-reading text-ink placeholder:text-ink/60"
          />
        </label>
        <p className="text-right text-meta tabular-nums text-ink/60">{note.length}/{FOCUS_NOTE_MAX_LENGTH_UI}</p>

        <label className="flex items-center gap-3 text-sm text-ink">
          <input
            type="checkbox"
            checked={publish}
            disabled={!trimmed}
            onChange={(e) => setPublish(e.target.checked)}
            className="h-4 w-4 accent-current"
          />
          Publicar como whisper privado
        </label>

        {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-ink/10 px-4 py-3 text-base text-ink transition-opacity duration-150 active:opacity-60"
          >
            Ahora no
          </button>
          <button
            type="button"
            disabled={busy || !trimmed}
            onClick={() => onSubmit({ note: trimmed, publish: publish && trimmed.length > 0 })}
            className="flex-1 rounded-full bg-ink px-4 py-3 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:opacity-40"
          >
            Guardar
          </button>
        </div>
      </div>
    </InitiativeSheet>
  );
}
