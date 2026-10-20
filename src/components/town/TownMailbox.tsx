'use client';

import { useEffect, useState, type ReactElement } from 'react';
import InitiativeSheet from '@/components/InitiativeSheet';
import type { VisitNote } from '@/lib/town-store';
import { deleteOwnNote, fetchOwnNotes, formatTownDate } from '@/components/town/town-api';

interface TownMailboxProps {
  readonly onClose: () => void;
}

const SMALL_BUTTON = 'inline-flex min-h-[44px] items-center text-meta font-medium text-ink underline-offset-4 active:opacity-60 disabled:opacity-40';

export default function TownMailbox({ onClose }: TownMailboxProps): ReactElement {
  const [notes, setNotes] = useState<readonly VisitNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchOwnNotes().then((res) => {
      if (!active) return;
      if (res.ok && res.data) setNotes(res.data.notes);
      else setError(res.error);
    });
    return () => {
      active = false;
    };
  }, []);

  async function remove(id: string): Promise<void> {
    setBusy(true);
    const res = await deleteOwnNote(id);
    setBusy(false);
    setConfirming(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setNotes((current) => (current ?? []).filter((n) => n.id !== id));
  }

  return (
    <InitiativeSheet title="Buzón" titleId="town-mailbox-title" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-ink/70">Notas que te dejan tus amigos al visitar tu pueblo. Solo las ves tú.</p>
        {error && (
          <p role="alert" className="text-sm font-medium text-ink">
            {error}
          </p>
        )}
        {!error && notes === null && <p className="text-meta text-ink/60">Cargando...</p>}
        {notes && notes.length === 0 && <p className="text-meta text-ink/60">El buzón está vacío.</p>}
        {notes && notes.length > 0 && (
          <ul className="divide-y divide-ink/10">
            {notes.map((note) => (
              <li key={note.id} className="space-y-1 py-3">
                <p className="font-reading text-reading text-ink">{note.body}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-meta text-ink/60">
                    {note.author.alias} · {formatTownDate(note.date)}
                  </p>
                  {confirming === note.id ? (
                    <span className="flex items-center gap-4">
                      <span className="text-meta text-ink/70">¿Borrar la nota?</span>
                      <button type="button" disabled={busy} onClick={() => void remove(note.id)} className={SMALL_BUTTON}>
                        Borrar
                      </button>
                      <button type="button" onClick={() => setConfirming(null)} className={SMALL_BUTTON}>
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(note.id)}
                      aria-label={`Borrar nota de ${note.author.alias}`}
                      className={SMALL_BUTTON}
                    >
                      Borrar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </InitiativeSheet>
  );
}
