'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactElement } from 'react';
import { Check, CircleAlert } from 'lucide-react';
import { VISIT_NOTE_MAX, type VisitorTown } from '@/lib/town';
import TownMap from '@/components/town/TownMap';
import TownList from '@/components/town/TownList';
import { fetchVisit, fetchVisitPieces, postVisitNote } from '@/components/town/town-api';
import type { DistrictPieces } from '@/lib/town-pieces';

interface TownVisitProps {
  readonly userId: string;
}

function NoteForm({ userId, onSent }: { readonly userId: string; readonly onSent: () => void }): ReactElement {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = body.trim();

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void postVisitNote(userId, trimmed).then((res) => {
          setBusy(false);
          if (res.ok) onSent();
          else setError(res.error);
        });
      }}
    >
      <label htmlFor="town-visit-note" className="block text-sm text-ink">
        Déjale una nota en el buzón
      </label>
      <input
        id="town-visit-note"
        value={body}
        maxLength={VISIT_NOTE_MAX}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Una línea, sin prisa"
        className="min-h-[44px] w-full rounded-lg border border-ink/10 bg-field px-3 font-reading text-base text-ink placeholder:text-ink/60 focus:border-ink focus:outline-none"
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-meta tabular-nums text-ink/60">
          {body.length}/{VISIT_NOTE_MAX} · una nota al día
        </span>
        <button
          type="submit"
          disabled={busy || trimmed === ''}
          className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas active:opacity-60 disabled:opacity-40"
        >
          Dejar nota
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-ink">
          {error}
        </p>
      )}
    </form>
  );
}

export default function TownVisit({ userId }: TownVisitProps): ReactElement {
  const [town, setTown] = useState<VisitorTown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'map' | 'list'>('map');
  const [sent, setSent] = useState(false);
  const [pieces, setPieces] = useState<readonly DistrictPieces[] | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void fetchVisit(userId).then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.ok && res.data) setTown(res.data.town);
      else setError(res.error);
    });
    void fetchVisitPieces(userId).then((res) => {
      if (active && res.ok && res.data) setPieces(res.data.districts);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  if (loading) return <p className="py-12 text-center text-sm text-ink/70">Cargando el pueblo...</p>;
  if (!town) {
    return (
      <div className="space-y-3 py-12">
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-ink">
          <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {error ?? 'No se pudo cargar el pueblo'}
        </p>
        <Link href="/pueblo" className="inline-flex min-h-[44px] items-center text-sm font-medium text-ink underline underline-offset-4">
          Volver a tu pueblo
        </Link>
      </div>
    );
  }

  const title = town.name ?? `Pueblo de ${town.ownerName}`;

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-title font-semibold text-ink">{title}</h1>
        {town.name && <p className="text-meta text-ink/60">De {town.ownerName}</p>}
      </header>

      <section className="rounded-xl bg-field p-3 text-ink">
        <div role="tablist" aria-label="Cómo ver el pueblo" className="flex gap-4 px-1">
          {(['map', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`min-h-[44px] border-b-2 px-1 text-sm ${view === v ? 'border-ink text-ink' : 'border-transparent text-ink/60'}`}
            >
              {v === 'map' ? 'Dibujo' : 'Lista'}
            </button>
          ))}
        </div>
        {view === 'map' ? (
          <TownMap scene={town.scene} label={`Mapa de ${title}`} pieces={pieces} />
        ) : (
          <div className="px-1">
            <TownList scene={town.scene} pieces={pieces} />
          </div>
        )}
      </section>

      <section className="rounded-xl bg-field p-4 text-ink">
        {town.noteLeftToday || sent ? (
          <p className="flex items-center gap-2 text-sm text-ink">
            <Check className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            Hoy ya le has dejado una nota.
          </p>
        ) : (
          <NoteForm userId={userId} onSent={() => setSent(true)} />
        )}
      </section>
    </div>
  );
}
